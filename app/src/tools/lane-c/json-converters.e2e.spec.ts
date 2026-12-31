import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const join = (...lines: string[]) => lines.join('\n');

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

function normalized(text: string) {
  return text
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

async function shown(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function shownNormalized(target: Locator, expected: string) {
  await expect
    .poll(async () => normalized(await target.innerText()), { timeout: 15000 })
    .toBe(expected);
}

async function includesNormalized(target: Locator, expected: string) {
  await expect
    .poll(async () => normalized(await target.innerText()), { timeout: 15000 })
    .toContain(expected);
}

async function excludesNormalized(target: Locator, expected: string) {
  await expect
    .poll(async () => normalized(await target.innerText()), { timeout: 15000 })
    .not.toContain(expected);
}

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

async function setCheckbox(page: Page, label: string, checked: boolean) {
  const checkbox = page.getByRole('checkbox', { name: label, exact: true });
  const current = (await checkbox.getAttribute('aria-checked')) === 'true';
  if (current !== checked) {
    await checkbox.click();
  }
  await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
  return checkbox;
}

test('json-to-go: edits root, package and tags, covers plain-type modes and omit-empty and rejects invalid JSON', async ({
  page,
}) => {
  const tool = texts('json-to-go');
  await page.goto('/json-to-go');
  const input = page.getByPlaceholder(tool['placeholder-put-your-json-string-here']);
  const output = area(page);

  await input.fill('{"name":"John","age":30}');
  await shownNormalized(
    output,
    join(
      '// Code generated from JSON Schema using quicktype. DO NOT EDIT.',
      '// To parse and unparse this JSON data, add this code to your project and do:',
      '//',
      '// myType, err := unmarshal_MyType(bytes)',
      '// bytes, err = myType.Marshal()',
      'package main',
      'import "encoding/json"',
      'func unmarshal_MyType(data []byte) (MyType, error) {',
      'var r MyType',
      'err := json.Unmarshal(data, &r)',
      'return r, err',
      '}',
      'func (r *MyType) Marshal() ([]byte, error) {',
      'return json.Marshal(r)',
      '}',
      'type MyType struct {',
      'Name string `json:"name"`',
      'Age int64 `json:"age"`',
      '}',
    ),
  );

  await page.getByLabel(tool['label-root-name'], { exact: true }).fill('Person');
  await page.getByLabel(tool['label-package-name'], { exact: true }).fill('models');
  await page
    .getByLabel(tool['label-list-of-tags-which-should-be-generated-for-fields'], { exact: true })
    .fill('json,yaml');
  await shownNormalized(
    output,
    join(
      '// Code generated from JSON Schema using quicktype. DO NOT EDIT.',
      '// To parse and unparse this JSON data, add this code to your project and do:',
      '//',
      '// person, err := unmarshal_Person(bytes)',
      '// bytes, err = person.Marshal()',
      'package models',
      'import "encoding/json"',
      'func unmarshal_Person(data []byte) (Person, error) {',
      'var r Person',
      'err := json.Unmarshal(data, &r)',
      'return r, err',
      '}',
      'func (r *Person) Marshal() ([]byte, error) {',
      'return json.Marshal(r)',
      '}',
      'type Person struct {',
      'Name string `json:"name" yaml:"name"`',
      'Age int64 `json:"age" yaml:"age"`',
      '}',
    ),
  );

  await setCheckbox(page, tool['tag-plain-types-only'], true);
  await shownNormalized(
    output,
    join(
      'type Person struct {',
      'Name string `json:"name" yaml:"name"`',
      'Age int64 `json:"age" yaml:"age"`',
      '}',
    ),
  );

  await setCheckbox(page, tool['tag-plain-types-with-package-only'], true);
  await shownNormalized(
    output,
    join(
      'package models',
      'type Person struct {',
      'Name string `json:"name" yaml:"name"`',
      'Age int64 `json:"age" yaml:"age"`',
      '}',
    ),
  );

  await setCheckbox(page, tool['tag-plain-types-with-package-only'], false);
  await setCheckbox(page, tool['tag-plain-types-only'], false);
  await input.fill('{"name":"John","none":null}');
  await setCheckbox(page, tool['tag-make-all-properties-optional'], true);
  await includesNormalized(output, 'None interface{} `json:"none" yaml:"none"`');
  await setCheckbox(page, tool['tag-omit-empty'], true);
  await includesNormalized(output, 'None interface{} `json:"none,omitempty" yaml:"none,omitempty"`');

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
});

test('json-to-php: covers root name, getters, setters, closing tag, optional properties and independent storage', async ({
  page,
}) => {
  const tool = texts('json-to-php');
  await page.goto('/json-to-php');
  const input = page.getByPlaceholder(tool['placeholder-put-your-json-string-here']);
  const output = area(page);

  await input.fill('{"name":"John"}');
  await includesNormalized(
    output,
    join(
      '<?php',
      '// This is an autogenerated file: GeneratedClass',
      'class GeneratedClass {',
      'private string $name; // json:name Required',
      '/**',
      '* @param string|null $name',
      '*/',
      'public function __construct(string $name) {',
      '$this->name = $name;',
      '}',
    ),
  );
  await includesNormalized(
    output,
    join(
      'public static function from_name(string $value): string {',
      'return $value; /*string*/',
      '}',
    ),
  );
  await includesNormalized(
    output,
    join(
      'public function get_name(): string {',
      'if (GeneratedClass::validate_name($this->name)) {',
      'return $this->name;',
      '}',
      "throw new Exception('never get to get_name GeneratedClass::name');",
      '}',
    ),
  );
  await includesNormalized(
    output,
    join(
      'public static function sample_name(): string {',
      "return 'GeneratedClass::name::31'; /*31:name*/",
      '}',
    ),
  );
  await expect.poll(async () => normalized(await output.innerText())).toMatch(/\?>\s*$/);

  await page.getByLabel(tool['label-root-name'], { exact: true }).fill('Person');
  await includesNormalized(output, 'class Person {');
  await includesNormalized(output, 'throw new Exception("Attribute Error:Person::name");');

  await setCheckbox(page, tool['tag-getter-without-validation'], true);
  await includesNormalized(
    output,
    join(
      'public function get_name(): string {',
      'return $this->name;',
      '}',
    ),
  );
  await excludesNormalized(
    output,
    join(
      'public function get_name(): string {',
      'if (Person::validate_name($this->name)) {',
      'return $this->name;',
    ),
  );

  await setCheckbox(page, tool['tag-create-getter'], false);
  await excludesNormalized(output, 'function get_name');
  await excludesNormalized(output, 'function sample_name');
  await setCheckbox(page, tool['tag-create-getter'], true);
  await setCheckbox(page, tool['tag-getter-without-validation'], false);

  await setCheckbox(page, tool['tag-make-all-properties-optional'], true);
  await includesNormalized(output, 'private ?string $name; // json:name Optional');
  await includesNormalized(output, 'public function __construct(?string $name) {');
  await setCheckbox(page, tool['tag-make-all-properties-optional'], false);
  await includesNormalized(output, 'private string $name; // json:name Required');

  await includesNormalized(
    output,
    join(
      'public function set_name(string $value) {',
      'if (Person::validate_name($value)) {',
      '$this->name = $value;',
      '}',
      '}',
    ),
  );
  await setCheckbox(page, tool['tag-create-setter'], false);
  await excludesNormalized(output, 'function set_name');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: tool['tag-create-setter'], exact: true })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(page.getByRole('checkbox', { name: tool['tag-php-closing-tag'], exact: true })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await input.fill('{"name":"John"}');
  await excludesNormalized(output, 'function set_name');
  await expect.poll(async () => normalized(await output.innerText())).toContain('?>');

  await setCheckbox(page, tool['tag-php-closing-tag'], false);
  await expect.poll(async () => normalized(await output.innerText())).not.toContain('?>');
  await setCheckbox(page, tool['tag-php-closing-tag'], true);
  await expect.poll(async () => normalized(await output.innerText())).toContain('?>');

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
});

test('json-to-python: covers root name, Python versions, classes-only, pythonic names, pydantic and optional properties', async ({
  page,
}) => {
  const tool = texts('json-to-python');
  await page.goto('/json-to-python');
  const input = page.getByPlaceholder(tool['placeholder-put-your-json-string-here']);
  const output = area(page);

  await input.fill('{"firstName":"John","age":30}');
  await includesNormalized(
    output,
    join(
      'class GeneratedClass:',
      'first_name: str',
      'age: int',
      'def __init__(self, first_name: str, age: int) -> None:',
      'self.first_name = first_name',
      'self.age = age',
    ),
  );
  await includesNormalized(
    output,
    join(
      '@staticmethod',
      "def from_dict(obj: Any) -> 'GeneratedClass':",
      'assert isinstance(obj, dict)',
      'first_name = from_str(obj.get("firstName"))',
      'age = from_int(obj.get("age"))',
      'return GeneratedClass(first_name, age)',
    ),
  );
  await includesNormalized(
    output,
    join(
      'def to_dict(self) -> dict:',
      'result: dict = {}',
      'result["firstName"] = from_str(self.first_name)',
      'result["age"] = from_int(self.age)',
      'return result',
    ),
  );
  await includesNormalized(
    output,
    join(
      'def generated_class_from_dict(s: Any) -> GeneratedClass:',
      'return GeneratedClass.from_dict(s)',
    ),
  );
  await includesNormalized(
    output,
    join(
      'def generated_class_to_dict(x: GeneratedClass) -> Any:',
      'return to_class(GeneratedClass, x)',
    ),
  );

  await page.getByLabel(tool['label-root-name'], { exact: true }).fill('Person');
  await includesNormalized(output, 'class Person:');
  await includesNormalized(
    output,
    join(
      'def person_from_dict(s: Any) -> Person:',
      'return Person.from_dict(s)',
    ),
  );
  await includesNormalized(
    output,
    join(
      'def person_to_dict(x: Person) -> Any:',
      'return to_class(Person, x)',
    ),
  );

  await setCheckbox(page, tool['tag-classes-only'], true);
  await shownNormalized(
    output,
    join(
      'class Person:',
      'first_name: str',
      'age: int',
      'def __init__(self, first_name: str, age: int) -> None:',
      'self.first_name = first_name',
      'self.age = age',
    ),
  );

  await setCheckbox(page, tool['tag-transform-property-names-to-be-pythonic'], false);
  await shownNormalized(
    output,
    join(
      'class Person:',
      'firstName: str',
      'age: int',
      'def __init__(self, firstName: str, age: int) -> None:',
      'self.firstName = firstName',
      'self.age = age',
    ),
  );
  await setCheckbox(page, tool['tag-transform-property-names-to-be-pythonic'], true);

  await chooseCustomSelect(page, 0, '3.5');
  await shownNormalized(
    output,
    join(
      'class Person:',
      'def __init__(self, first_name, age):',
      'self.first_name = first_name',
      'self.age = age',
    ),
  );

  await chooseCustomSelect(page, 0, '3.7');
  await shownNormalized(
    output,
    join(
      'from dataclasses import dataclass',
      '@dataclass',
      'class Person:',
      'first_name: str',
      'age: int',
    ),
  );

  await chooseCustomSelect(page, 0, '3.6');
  await setCheckbox(page, tool['tag-uses-pydantic-basemodel'], true);
  await shownNormalized(
    output,
    join(
      'from pydantic import BaseModel',
      'class Person(BaseModel):',
      'first_name: str',
      'age: int',
    ),
  );
  await setCheckbox(page, tool['tag-uses-pydantic-basemodel'], false);

  await setCheckbox(page, tool['tag-classes-only'], false);
  await excludesNormalized(output, 'if self.first_name is not None:');
  await setCheckbox(page, tool['tag-make-all-properties-optional'], true);
  await includesNormalized(output, 'if self.first_name is not None:');
  await setCheckbox(page, tool['tag-make-all-properties-optional'], false);
  await excludesNormalized(output, 'if self.first_name is not None:');

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
});

test('json-to-schema: formats JSON, generic, MySQL, Mongoose, BigQuery and ClickHouse schemas and rejects invalid JSON', async ({
  page,
}) => {
  const tool = texts('json-to-schema');
  await page.goto('/json-to-schema');
  const input = page.getByTestId('input');
  const output = area(page);
  const tableName = page.getByLabel(tool['label-table-name'], { exact: true });

  await input.fill('{"id":1,"name":"John","tags":["a","b"]}');
  await tableName.fill('people');
  await shown(
    output,
    join(
      '{',
      '  "$schema": "http://json-schema.org/draft-04/schema#",',
      '  "title": "people",',
      '  "type": "object",',
      '  "properties": {',
      '    "id": {',
      '      "type": "number"',
      '    },',
      '    "name": {',
      '      "type": "string"',
      '    },',
      '    "tags": {',
      '      "type": "array",',
      '      "items": {',
      '        "type": "string"',
      '      }',
      '    }',
      '  }',
      '}',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-generic']);
  await expect(tableName).toHaveCount(0);
  await shown(
    output,
    join(
      '{',
      '  "id": {',
      '    "type": "number"',
      '  },',
      '  "name": {',
      '    "type": "string"',
      '  },',
      '  "tags": {',
      '    "type": "array"',
      '  }',
      '}',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-mysql-table-schema']);
  await expect(tableName).toHaveValue('people');
  await shown(
    output,
    join(
      'CREATE TABLE people (',
      '  id INT,',
      '  name TEXT,',
      '  PRIMARY KEY (id)',
      ');',
      '',
      'CREATE TABLE people_tags (',
      '  people_id INT,',
      '  id INT,',
      '  value TEXT,',
      '  PRIMARY KEY (id),',
      '  FOREIGN KEY (people_id) REFERENCES people(id)',
      ');',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-mongoose-schema']);
  await expect(tableName).toHaveCount(0);
  await shown(
    output,
    join(
      '{',
      '  "id": {',
      '    "type": "Number"',
      '  },',
      '  "name": {',
      '    "type": "String"',
      '  },',
      '  "tags": {',
      '    "type": [',
      '      "String"',
      '    ]',
      '  }',
      '}',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-google-bigquery-schema']);
  await expect(tableName).toHaveCount(0);
  await shown(
    output,
    join(
      '[',
      '  {',
      '    "name": "id",',
      '    "type": "INTEGER",',
      '    "mode": "NULLABLE"',
      '  },',
      '  {',
      '    "name": "name",',
      '    "type": "STRING",',
      '    "mode": "NULLABLE"',
      '  },',
      '  {',
      '    "name": "tags",',
      '    "type": "STRING",',
      '    "mode": "REPEATED"',
      '  }',
      ']',
    ),
  );

  await chooseCustomSelect(page, 0, tool['label-clickhouse-table-schema']);
  await expect(tableName).toHaveValue('people');
  await shown(
    output,
    'CREATE TABLE people (  id Int32,  name String) ENGINE = MergeTree(theDateField, (id, theDateField), 8192);CREATE TABLE people_tags (  people_id Int32,  id Int32,  value String) ENGINE = Memory;',
  );

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
  await shown(output, '');
});

test('json-to-sql-ddl: writes CREATE TABLE for flat and nested JSON with a custom name and rejects invalid JSON', async ({
  page,
}) => {
  const tool = texts('json-to-sql-ddl');
  await page.goto('/json-to-sql-ddl');
  const input = page.getByTestId('input');
  const output = area(page);
  await page.getByLabel(tool['label-table-name'], { exact: true }).fill('users');

  await input.fill('{"id":1,"name":"John"}');
  await shown(
    output,
    join(
      'CREATE TABLE users (',
      '  id INT,',
      '  name TEXT,',
      '  PRIMARY KEY (id)',
      ');',
    ),
  );

  await input.fill('{"id":1,"profile":{"city":"Paris"}}');
  await shown(
    output,
    join(
      'CREATE TABLE users (',
      '  id INT,',
      '  PRIMARY KEY (id)',
      ');',
      '',
      'CREATE TABLE users_profile (',
      '  users_id INT,',
      '  id INT,',
      '  city TEXT,',
      '  PRIMARY KEY (id),',
      '  FOREIGN KEY (users_id) REFERENCES users(id)',
      ');',
    ),
  );

  await input.fill('{');
  await expect(page.locator('.feedback')).toHaveText(tool['message-provided-json-is-not-valid']);
  await shown(output, '');
});