
export interface IUserDto {
  id: string;
  userName: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  imageUrl: string | null;
  /**
   * Roles del usuario (SPEC 06, R1): los trae el login y GET /api/Users/me. Ausente en una sesión
   * guardada antes del SPEC 06: el guard por rol espera a /me antes de decidir.
   */
  roles?: string[];
}

export interface IUserDtoDetails extends IUserDto {
  roles: string[];
}

export interface ICreateUserDto {
  userName: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
}

export interface IUpdateUserDto {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  roles: string[];
  imageUrl: string;
}

export interface ILoginDto {
  userName: string;
  password: string;
}

