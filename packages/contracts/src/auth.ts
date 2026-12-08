import type { UserRole } from './enums.js';

export interface AuthLoginRequest {
  username: string;
  password: string;
}

export interface AuthWarehouseDto {
  id: string;
  code: string;
  name: string;
}

export interface AuthActorDto {
  account_id: string;
  username: string;
  display_name: string;
  role: UserRole;
  warehouses: AuthWarehouseDto[];
}

export interface AuthSessionResponse {
  actor: AuthActorDto;
  mode: 'UJI';
  expires_at: string;
}
