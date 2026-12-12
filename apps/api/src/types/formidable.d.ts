declare module 'formidable' {
  import type { Request } from 'express';

  export interface File {
    filepath: string;
    originalFilename: string | null;
    size: number;
    mimetype: string | null;
  }
  export type Fields = Record<string, string | string[] | undefined>;
  export type Files = Record<string, File | File[] | undefined>;
  export interface Options {
    multiples?: boolean;
    maxFiles?: number;
    maxFileSize?: number;
    maxTotalFileSize?: number;
    maxFields?: number;
    maxFieldsSize?: number;
    allowEmptyFiles?: boolean;
    keepExtensions?: boolean;
  }
  export interface IncomingForm {
    parse(request: Request, callback: (error: Error | null, fields: Fields, files: Files) => void): void;
  }
  export default function formidable(options?: Options): IncomingForm;
}
