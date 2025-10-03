// src/app/core/services/stack-api.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, timer } from 'rxjs';
import { catchError, retry, timeout, shareReplay } from 'rxjs/operators';
import { ConfigurationService } from '../config/configuration.service';
import { MockStackApiService } from './mock-stack-api.service';
import {
  Stack,
  CreateStackRequest,
  UpdateStackRequest,
  PatchStackRequest,
  StackListResponse,
  StackQueryParams,
} from '../../features/stacks/models/stack.model';

@Injectable({
  providedIn: 'root',
})
export class StackApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigurationService);
  private readonly mockApi = inject(MockStackApiService);

  private readonly baseUrl = this.config.apiUrl;
  private readonly apiTimeout = this.config.apiTimeout;
  private readonly retryAttempts = this.config.retryAttempts;

  /**
   * Gets list of stacks with optional filtering and pagination
   */
  getStacks(params?: StackQueryParams): Observable<StackListResponse> {
    if (this.config.useMockAPI()) {
      return this.mockApi.getStacks(params);
    }

    let httpParams = new HttpParams();

    if (params) {
      Object.keys(params).forEach((key) => {
        const value = params[key as keyof StackQueryParams];
        if (value !== undefined && value !== null) {
          httpParams = httpParams.set(key, String(value));
        }
      });
    }

    return this.http
      .get<StackListResponse>(`${this.baseUrl()}/stacks`, { params: httpParams })
      .pipe(
        timeout(this.apiTimeout()),
        retry({
          count: this.retryAttempts(),
          delay: (error, retryCount) =>
            this.shouldRetry(error)
              ? timer(this.calculateRetryDelay(retryCount))
              : throwError(() => error),
        }),
        catchError(this.handleError),
        shareReplay(1)
      );
  }

  /**
   * Gets a single stack by ID
   */
  getStack(id: string): Observable<Stack> {
    if (this.config.useMockAPI()) {
      return this.mockApi.getStack(id);
    }

    return this.http.get<Stack>(`${this.baseUrl()}/stacks/${id}`).pipe(
      timeout(this.apiTimeout()),
      retry({
        count: this.retryAttempts(),
        delay: (error, retryCount) =>
          this.shouldRetry(error)
            ? timer(this.calculateRetryDelay(retryCount))
            : throwError(() => error),
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Creates a new stack
   */
  createStack(request: CreateStackRequest): Observable<Stack> {
    if (this.config.useMockAPI()) {
      return this.mockApi.createStack(request);
    }

    return this.http
      .post<Stack>(`${this.baseUrl()}/stacks`, request)
      .pipe(timeout(this.apiTimeout()), catchError(this.handleError));
  }

  /**
   * Updates an entire stack (PUT)
   */
  updateStack(id: string, request: UpdateStackRequest): Observable<Stack> {
    if (this.config.useMockAPI()) {
      return this.mockApi.updateStack(id, request);
    }

    return this.http
      .post<Stack>(`${this.baseUrl()}/stacks/${id}`, request)
      .pipe(timeout(this.apiTimeout()), catchError(this.handleError));
  }

  /**
   * Partially updates a stack (PATCH)
   */
  patchStack(id: string, request: PatchStackRequest): Observable<Stack> {
    if (this.config.useMockAPI()) {
      return this.mockApi.patchStack(id, request);
    }

    return this.http
      .patch<Stack>(`${this.baseUrl()}/stacks/${id}`, request)
      .pipe(timeout(this.apiTimeout()), catchError(this.handleError));
  }

  /**
   * Deletes a stack
   */
  deleteStack(id: string): Observable<void> {
    if (this.config.useMockAPI()) {
      return this.mockApi.deleteStack(id);
    }

    return this.http
      .delete<void>(`${this.baseUrl()}/stacks/${id}`)
      .pipe(timeout(this.apiTimeout()), catchError(this.handleError));
  }

  /**
   * Determines if an error should trigger a retry
   */
  private shouldRetry(error: HttpErrorResponse): boolean {
    // Retry on network errors or 5xx server errors
    return error.status === 0 || (error.status >= 500 && error.status < 600);
  }

  /**
   * Calculates exponential backoff delay for retries
   */
  private calculateRetryDelay(retryCount: number): number {
    return Math.min(1000 * Math.pow(2, retryCount - 1), 10000);
  }

  /**
   * Centralized error handling
   */
  private handleError = (error: HttpErrorResponse): Observable<never> => {
    let errorMessage = 'An unknown error occurred';

    if (error.error instanceof ErrorEvent) {
      // Client-side or network error
      errorMessage = `Network error: ${error.error.message}`;
      if (this.config.enableLogging()) {
        console.error('Client-side error:', error.error);
      }
    } else {
      // Backend returned an unsuccessful response code
      errorMessage = `Server error: ${error.status} - ${error.message}`;
      if (this.config.enableLogging()) {
        console.error(`Backend returned code ${error.status}:`, error.error);
      }

      // Handle specific status codes
      switch (error.status) {
        case 400:
          errorMessage = 'Bad request. Please check your input.';
          break;
        case 401:
          errorMessage = 'Unauthorized. Please log in.';
          break;
        case 403:
          errorMessage = 'Forbidden. You do not have permission.';
          break;
        case 404:
          errorMessage = 'Resource not found.';
          break;
        case 409:
          errorMessage = 'Conflict. The resource already exists.';
          break;
        case 422:
          errorMessage = 'Validation error. Please check your input.';
          break;
        case 429:
          errorMessage = 'Too many requests. Please try again later.';
          break;
        case 500:
          errorMessage = 'Internal server error. Please try again later.';
          break;
        case 503:
          errorMessage = 'Service unavailable. Please try again later.';
          break;
      }
    }

    return throwError(() => ({
      message: errorMessage,
      status: error.status,
      originalError: error,
    }));
  };
}
