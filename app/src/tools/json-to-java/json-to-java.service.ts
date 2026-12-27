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
    let type: string;
    if (Array.isArray(value)) {
      const items = value.filter(item => item !== null);
      if (items.length > 0 && items.every(item => typeof item === 'object' && !Array.isArray(item))) {
        const typeName = capitalizeFirstLetter(fixListClass(key));
        type = `List<${typeName}>`;
        objects[typeName] = items[0];
      } else {
        // A list of plain values needs no class of its own.
        type = `List<${listType(items)}>`;
      }
    } else if (value !== null && typeof value === 'object') {
      type = capitalizeFirstLetter(key);
      objects[type] = value;
    } else {
      type = javaType(value);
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
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'Long' : 'Double';
  }
  return value === null || typeof value === 'object' ? 'Object' : capitalizeFirstLetter(typeof value);
}

// One type that holds every item of a list.
function listType(items: unknown[]) {
  const types = [...new Set(items.map(javaType))];
  if (types.length === 1) {
    return types[0];
  }
  return types.length > 0 && types.every(type => type === 'Long' || type === 'Double') ? 'Double' : 'Object';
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
