// piexifjs ships no types; only what this tool uses is described.
declare module 'piexifjs' {
  type Ifd = Record<number, unknown>;
  interface ExifObject {
    '0th': Ifd;
    Exif: Ifd;
    GPS: Ifd;
    Interop: Ifd;
    '1st': Ifd;
    thumbnail: string | null;
  }
  const piexif: {
    load: (jpeg: string) => ExifObject;
    dump: (exif: ExifObject) => string;
    insert: (exifBytes: string, jpeg: string) => string;
    ImageIFD: Record<string, number>;
    ExifIFD: Record<string, number>;
  };
  export default piexif;
}
