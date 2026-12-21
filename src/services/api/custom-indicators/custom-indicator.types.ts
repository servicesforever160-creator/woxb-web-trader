export interface CreateCustomIndicatorPayload {
  name: string;
  pine_script: string;
}

export type UpdateCustomIndicatorPayload =
  | { name: string; pine_script?: string }
  | { name?: string; pine_script: string };

export interface CustomIndicator extends CreateCustomIndicatorPayload {
  id: string;
  created_at: string;
  updated_at: string;
}
