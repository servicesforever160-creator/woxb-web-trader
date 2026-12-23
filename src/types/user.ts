export type User = {
  id: string;
  name: string;
  email: string;
  phoneCode: string;
  phone: string;
  country: string;
  address: string;

  language: string;

  password: string;
  refreshToken: string | null;

  two_factor_secret: string | null;
  two_factor_enables: boolean;
  two_factor_verified: boolean;

  email_verified: boolean;
  email_verified_at: Date | null;

  kyc: UserKyc[];

  settings: UserSettings;

  created_at: Date;
  updated_at: Date;
};

export type KycStatus =
  | "accepted"
  | "rejected"
  | "pending"
  | "not_verified";

export type KycType =
  | "national_id"
  | "passport"
  | "driving_license";

export enum KycSubmissionType {
  DOCUMENT = "document",
  SELFIE = "selfie",
}

export interface UserKyc {
  id: string;

  front: string;
  back: string | null;
  document_selfie: string;

  type: KycSubmissionType;
  kyc_type: KycType;
  kyc_verified: KycStatus;

  suspended: boolean;

  font_valid: boolean;
  back_valid: boolean;
  selfie_valid: boolean;

  created_at: string;
  updated_at: string;
}

export type ProtectedUser = {
  id: string;
  name: string;
  email: string;
  phoneCode: string;
  phone: string;
  country: string;
  address: string;

  two_factor_enables: boolean;
  two_factor_verified: boolean;

  email_verified: boolean;
  email_verified_at: Date | null;

  phone_verified: boolean;
  phone_verified_at: Date | null;

  kyc: UserKyc[] | undefined;

  settings: UserSettings;

  language: string;

  created_at: Date;
  updated_at: Date;

  suspended: boolean;
};

export type SessionUser = ProtectedUser & {
  verifiedAuthenticatorAtLogin?: boolean;
};

export type UserSettings = {
  id: string;
  user_id: string;

  notifications: boolean;
  email_notifications: boolean;
  newsletter: boolean;
  trade_close_alerts: boolean;
  trade_price_alerts: boolean;
  margin_call_alerts: boolean;
  authenticator_login: boolean;
  authenticator_password_change: boolean;

  updated_at: string;
}

export enum UserSource {
  ORGANIC = "organic",
  FACEBOOK = "facebook",
  INSTAGRAM = "instagram",
  OTHER = "other",
}
