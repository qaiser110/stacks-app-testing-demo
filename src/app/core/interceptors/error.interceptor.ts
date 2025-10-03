export class ErrorInterceptor {
  intercept(response: Response): Response {
    if (!response.ok) {
      // In a real app you'd map status codes to error types
      console.error('HTTP Error', response.status, response.statusText);
    }
    return response;
  }
}
