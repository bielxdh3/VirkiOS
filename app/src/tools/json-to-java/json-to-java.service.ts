type Sample = Record<string, unknown>;

export function convert(className: string, data: string | null) {
  if (data === null) {
    return '';
  }
  const obj = JSON.parse(data);
  // Only an object has fields to declare.
  if (typeof obj !== 'object' || obj === null) {
    return '';
  }
  return declare(capitalizeFirstLetter(className || 'Result'), [obj]);
}

// A class holds every field that any of its samples has.
function declare(className: string, samples: Sample[]): string {
  const classes: Record<string, Sample[]> = {};
  let result = `public class ${className} {\n`;
  for (const key of new Set(samples.flatMap(sample => Object.keys(sample)))) {
    const values = samples.filter(sample => Object.hasOwn(sample, key)).map(sample => sample[key]);
    result += `\tpublic ${typeOf(values, key, classes)} ${key};\n`;
  }
  result += '}\n';
  for (const [name, nested] of Object.entries(classes)) {
    result += declare(name, nested);
  }
  return result;
}

// One type that holds every value: nulls say nothing, and unlike kinds only share Object.
function typeOf(values: unknown[], key: string, classes: Record<string, Sample[]>, inList = false): string {
  const present = values.filter(value => value !== null);
  if (present.length === 0) {
    return 'Object';
  }
  if (present.every(value => Array.isArray(value))) {
    return `List<${typeOf(present.flat(1), key, classes, true)}>`;
  }
  if (present.every(value => typeof value === 'object' && !Array.isArray(value))) {
    // The class of a list is named for one of its items.
    const name = capitalizeFirstLetter(inList ? fixListClass(key) : key);
    classes[name] = [...(classes[name] ?? []), ...(present as Sample[])];
    return name;
  }
  const types = [...new Set(present.map(javaType))];
  if (types.length === 1) {
    return types[0];
  }
  return types.every(type => type === 'Long' || type === 'Double') ? 'Double' : 'Object';
}

function javaType(value: unknown) {
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'Long' : 'Double';
  }
  return typeof value === 'object' ? 'Object' : capitalizeFirstLetter(typeof value);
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
