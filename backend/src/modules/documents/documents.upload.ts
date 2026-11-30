
/**
 * FSD-2.40 — Secure document upload.
 *
 * BR-98:
 * PDF/JPG/PNG/DOCX maksimal 10 MB.
 *
 * Pemeriksaan:
 * 1. Ekstensi file.
 * 2. MIME type.
 * 3. Signature awal file.
 *
 * Penyimpanan permanen dilakukan melalui lib/storage.ts.
 */

import multer from 'multer';
import path from 'node:path';
import type { RequestHandler } from 'express';

import { AppError } from '../../lib/AppError.js';

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

const ALLOWED_DOCUMENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function hasValidSignature(file: Express.Multer.File): boolean {
  const extension = path.extname(file.originalname).toLowerCase();
  const buffer = file.buffer;

  switch (extension) {
    case '.pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';

    case '.jpg':
    case '.jpeg':
      return (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
      );

    case '.png':
      return buffer
        .subarray(0, 8)
        .equals(
          Buffer.from([
            0x89, 0x50, 0x4e, 0x47,
            0x0d, 0x0a, 0x1a, 0x0a,
          ]),
        );

    case '.docx':
      // DOCX merupakan paket ZIP/OOXML.
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        buffer[2] === 0x03 &&
        buffer[3] === 0x04
      );

    default:
      return false;
  }
}

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: MAX_DOCUMENT_BYTES,
    files: 1,
  },

  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    const expectedMime = ALLOWED_DOCUMENT_TYPES[extension];

    if (!expectedMime || expectedMime !== file.mimetype) {
      return callback(
        new AppError(
          'ERR-VAL-05',
          'File harus PDF, JPG, PNG, atau DOCX dengan ukuran maksimal 10 MB',
        ),
      );
    }

    callback(null, true);
  },
});

const uploadSingle = upload.single('file');

export const documentUpload: RequestHandler = (
  req,
  res,
  next,
) => {
  uploadSingle(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            'ERR-VAL-05',
            'Ukuran dokumen maksimal 10 MB',
          ),
        );
      }

      return next(
        new AppError(
          'ERR-VAL-05',
          'File dokumen tidak dapat diproses',
        ),
      );
    }

    if (error) {
      return next(error);
    }

    if (req.file && !hasValidSignature(req.file)) {
      return next(
        new AppError(
          'ERR-VAL-05',
          'Isi file tidak sesuai dengan format dokumen yang dipilih',
        ),
      );
    }

    next();
  });
};
