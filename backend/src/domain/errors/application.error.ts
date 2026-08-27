export class ApplicationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class AuthenticationRequiredError extends ApplicationError {
  constructor() {
    super('AUTHENTICATION_REQUIRED', 'Authentication is required', 401);
  }
}

export class InvalidInputError extends ApplicationError {
  constructor(message: string) {
    super('INVALID_INPUT', message, 400);
  }
}

export class InvalidCredentialsError extends ApplicationError {
  constructor(message = 'Invalid email or password') {
    super('INVALID_CREDENTIALS', message, 401);
  }
}
