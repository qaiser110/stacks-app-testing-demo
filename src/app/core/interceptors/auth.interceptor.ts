import { ConfigurationService } from '../config/configuration.service';

export class AuthInterceptor {
  constructor(private config: ConfigurationService) {}

  intercept(request: Request): Request {
    // Example: attach Authorization header when token exists
    const token = (globalThis as any).__AUTH_TOKEN__;
    const headers = new Headers(request.headers);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return new Request(request, { headers });
  }
}
