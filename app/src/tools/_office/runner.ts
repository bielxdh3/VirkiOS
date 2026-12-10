// Hands a job to the shared LibreOffice client and turns its failures into the errors `service.ts` knows.
import { LibreOfficeError, convertWithLibreOffice } from '@/virki/kit/libreoffice';
import { ConvertFailedError, EngineFailedError, LockedError } from './service';
import type { OfficeEngine } from './service';

export { libreOfficeEngine };

const libreOfficeEngine: OfficeEngine = async (job, signal) => {
  try {
    return await convertWithLibreOffice(job, signal);
  }
  catch (error) {
    if (!(error instanceof LibreOfficeError)) {
      throw error;
    }
    const Failure = error.kind === 'engine' ? EngineFailedError : error.kind === 'password' ? LockedError : ConvertFailedError;
    throw new Failure(error.message);
  }
};
