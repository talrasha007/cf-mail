import type { ErrorCode } from '../shared/locale.ts';

export interface Env {
  EMAIL: R2Bucket;
  ASSETS: Fetcher;
  ACCESS_TEAM: string;
  ACCESS_AUD: string;
  ALLOWED_EMAILS: string;
  SPAM_SENDERS?: string;
  SUSPECT_SENDERS?: string;
}

export class HttpError extends Error {
  status: number;
  code: ErrorCode;
  constructor(status: number, code: ErrorCode) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
