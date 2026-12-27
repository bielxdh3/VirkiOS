const equivalence: { [key: string]: string } = {
  number: 'Long',
};

export function convert(className: string, data: string | null) {
  if (data === null) {
    return '';
  }
  const obj = JSON.parse(data);
  // Only an object has fields to declare.
  if (typeof obj !== 'object' || obj === null) {
    return '';
  }
  if (className === '') {
    className = 'Result';
  }
  const keys = Object.keys(obj);
  const objects: { [key: string]: any } = {};
  className = capitalizeFirstLetter(className);
  let result = `public class ${className} {\n`;
  for (const i in keys) {
    const key = keys[i];
    const value = obj[key];
    let type = typeof value as string;
    if (Array.isArray(value)) {
      const item = value[0];
      if (typeof item === 'object' && item !== null) {
        const typeName = capitalizeFirstLetter(fixListClass(key));
        type = `List<${typeName}>`;
        objects[typeName] = item;
      } else {
        // A list of plain values needs no class of its own.
        type = `List<${javaType(item)}>`;
      }
    } else if (value === null) {
      type = 'Object';
    } else if (type === 'object') {
      type = capitalizeFirstLetter(key);
      objects[type] = value;
    } else if (equivalence[type] !== undefined) {
      type = equivalence[type];
    } else {
      type = capitalizeFirstLetter(type);
    }
    result += `\tpublic ${type} ${key};\n`;
  }
  result += '}\n';
  for (const clazzname in objects) {
    result += convert(clazzname, JSON.stringify(objects[clazzname]));
  }
  return result;
}

function javaType(value: unknown) {
  if (value === null || value === undefined) {
    return 'Object';
  }
  const type = typeof value;
  return equivalence[type] ?? capitalizeFirstLetter(type);
}

function fixListClass(string: string) {
  if (string.endsWith('s')) {
    return string.substring(0, string.length - 1);
  }
  return string;
}

function capitalizeFirstLetter(string: string) {
  return string.charAt(0).toUpperCase() + string.slice(1);
}
