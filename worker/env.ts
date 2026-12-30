export interface Env {
  EMAIL: R2Bucket;
  ASSETS: Fetcher;
  MAIL_DOMAINS: string;
  ACCESS_TEAM: string;
  ACCESS_AUD: string;
  ALLOWED_EMAILS: string;
  SPAM_SENDERS?: string;
  SUSPECT_SENDERS?: string;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
