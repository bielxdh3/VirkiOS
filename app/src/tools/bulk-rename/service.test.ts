import { describe, expect, it } from 'vitest';
import { renameAll, renameOne, safeName } from './service';

describe('renameOne', () => {
  it('fills the number, padded, and keeps the old extension', () => {
    expect(renameOne('IMG_0042.JPG', 'holiday-{n}', 7, 3, '2026-12-09')).toBe('holiday-007.JPG');
  });

  it('knows {name}, {ext} and {date}', () => {
    expect(renameOne('cat.png', '{date}_{name}', 1, 1, '2026-12-09')).toBe('2026-12-09_cat.png');
    expect(renameOne('cat.png', '{name}-copy.{ext}', 1, 1, '2026-12-09')).toBe('cat-copy.png');
  });

  it('handles files without an extension and names with several dots', () => {
    expect(renameOne('README', 'doc-{n}', 2, 1, 'd')).toBe('doc-2');
    expect(renameOne('a.tar.gz', '{n}', 1, 2, 'd')).toBe('01.gz');
  });

  it('replaces characters a file name cannot have', () => {
    expect(renameOne('a.txt', 'x/y:{n}', 1, 1, 'd')).toBe('x_y_1.txt');
    expect(safeName('what?.')).toBe('what_');
  });

  it('an empty result becomes "file"', () => {
    expect(renameOne('a.txt', '', 1, 1, 'd')).toBe('file.txt');
  });
});

describe('renameAll', () => {
  it('numbers from the start value, in order', () => {
    expect(renameAll(['b.jpg', 'a.jpg', 'c.png'], 'photo-{n}', 10, 1, 'd')).toEqual(['photo-10.jpg', 'photo-11.jpg', 'photo-12.png']);
  });

  it('never gives two files the same name', () => {
    expect(renameAll(['a.jpg', 'b.jpg', 'c.jpg'], 'same', 1, 1, 'd')).toEqual(['same.jpg', 'same (2).jpg', 'same (3).jpg']);
    expect(renameAll(['a.jpg', 'b.JPG'], 'x', 1, 1, 'd')).toEqual(['x.jpg', 'x (2).JPG']);
  });
});
