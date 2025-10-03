// src/app/core/services/stack-api.service.spec.ts
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { StackApiService } from './stack-api.service';
import { ConfigurationService } from '../config/configuration.service';
import { MockStackApiService } from './mock-stack-api.service';
import { Stack, StackStatus, CreateStackRequest } from '../../features/stacks/models/stack.model';

describe('StackApiService', () => {
  let service: StackApiService;
  let httpMock: HttpTestingController;
  let configService: ConfigurationService;
  let mockApiService: MockStackApiService;

  const mockStack: Stack = {
    id: 'stack-001',
    name: 'Test Stack',
    description: 'Test description',
    status: StackStatus.ACTIVE,
    resources: [],
    tags: {},
    owner: 'test@example.com',
    createdAt: new Date(),
    updatedAt: new Date(),
    region: 'us-east-1',
    environment: 'development',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [StackApiService, ConfigurationService, MockStackApiService],
    });

    service = TestBed.inject(StackApiService);
    httpMock = TestBed.inject(HttpTestingController);
    configService = TestBed.inject(ConfigurationService);
    mockApiService = TestBed.inject(MockStackApiService);

    // Ensure we're using real API, not mock
    configService.updateConfig({ useMockAPI: false });
  });

  afterEach(() => {
    httpMock.verify(); // Verify no outstanding HTTP requests
  });

  describe('getStacks', () => {
    it('should fetch stacks list', (done) => {
      const mockResponse = {
        stacks: [mockStack],
        total: 1,
        page: 1,
        pageSize: 10,
      };

      service.getStacks().subscribe((response) => {
        expect(response).toEqual(mockResponse);
        expect(response.stacks.length).toBe(1);
        done();
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      expect(req.request.method).toBe('GET');
      req.flush(mockResponse);
    });

    it('should include query parameters', (done) => {
      service
        .getStacks({
          page: 2,
          pageSize: 20,
          status: StackStatus.ACTIVE,
          environment: 'production',
        })
        .subscribe(() => done());

      const req = httpMock.expectOne((req) => req.url === 'https://api.example.com/stacks');

      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('pageSize')).toBe('20');
      expect(req.request.params.get('status')).toBe('ACTIVE');
      expect(req.request.params.get('environment')).toBe('production');

      req.flush({ stacks: [], total: 0, page: 2, pageSize: 20 });
    });

    it('should omit undefined query parameters', (done) => {
      service.getStacks({ page: 1 }).subscribe(() => done());

      const req = httpMock.expectOne('https://api.example.com/stacks?page=1');
      expect(req.request.params.has('status')).toBe(false);
      expect(req.request.params.has('environment')).toBe(false);

      req.flush({ stacks: [], total: 0, page: 1, pageSize: 10 });
    });

    it('should handle HTTP errors', (done) => {
      service.getStacks().subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(500);
          expect(error.message).toContain('Server error');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });
    });

    it('should timeout after configured duration', (done) => {
      configService.updateConfig({ apiTimeout: 100 });

      service.getStacks().subscribe({
        next: () => fail('Should have timed out'),
        error: (error) => {
          expect(error.name).toBe('TimeoutError');
          done();
        },
      });

      // Don't respond to the request, let it timeout
      httpMock.expectOne('https://api.example.com/stacks');
    }, 10000);

    it('should share replay for concurrent requests', (done) => {
      const mockResponse = { stacks: [mockStack], total: 1, page: 1, pageSize: 10 };
      let callCount = 0;

      const subscription1 = service.getStacks().subscribe(() => {
        callCount++;
        if (callCount === 2) done();
      });

      const subscription2 = service.getStacks().subscribe(() => {
        callCount++;
        if (callCount === 2) done();
      });

      // Should only make one HTTP request despite two subscriptions
      const requests = httpMock.match('https://api.example.com/stacks');
      expect(requests.length).toBe(1);
      requests[0].flush(mockResponse);
    });
  });

  describe('getStack', () => {
    it('should fetch single stack by ID', (done) => {
      service.getStack('stack-001').subscribe((stack) => {
        expect(stack).toEqual(mockStack);
        expect(stack.id).toBe('stack-001');
        done();
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      expect(req.request.method).toBe('GET');
      req.flush(mockStack);
    });

    it('should handle 404 not found', (done) => {
      service.getStack('non-existent').subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(404);
          expect(error.message).toBe('Resource not found.');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/non-existent');
      req.flush('Not Found', { status: 404, statusText: 'Not Found' });
    });

    it('should retry on server errors', (done) => {
      configService.updateConfig({ retryAttempts: 2 });
      let attemptCount = 0;

      service.getStack('stack-001').subscribe({
        next: (stack) => {
          expect(stack).toEqual(mockStack);
          expect(attemptCount).toBe(2); // Initial + 2 retries
          done();
        },
      });

      // First request fails
      const req1 = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      attemptCount++;
      req1.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

      // Second request fails
      setTimeout(() => {
        const req2 = httpMock.expectOne('https://api.example.com/stacks/stack-001');
        attemptCount++;
        req2.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

        // Third request succeeds
        setTimeout(() => {
          const req3 = httpMock.expectOne('https://api.example.com/stacks/stack-001');
          attemptCount++;
          req3.flush(mockStack);
        }, 1100);
      }, 1100);
    }, 10000);

    it('should not retry on client errors (4xx)', (done) => {
      service.getStack('stack-001').subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(400);
          done();
        },
      });

      const requests = httpMock.match('https://api.example.com/stacks/stack-001');
      expect(requests.length).toBe(1); // Should not retry
      requests[0].flush('Bad Request', { status: 400, statusText: 'Bad Request' });
    });
  });

  describe('createStack', () => {
    it('should create new stack', (done) => {
      const request: CreateStackRequest = {
        name: 'New Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      service.createStack(request).subscribe((stack) => {
        expect(stack).toEqual(mockStack);
        done();
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(request);
      req.flush(mockStack);
    });

    it('should handle validation errors', (done) => {
      const request: CreateStackRequest = {
        name: '',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      service.createStack(request).subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(422);
          expect(error.message).toBe('Validation error. Please check your input.');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.flush(
        { error: 'Validation failed' },
        { status: 422, statusText: 'Unprocessable Entity' }
      );
    });

    it('should handle conflict errors', (done) => {
      const request: CreateStackRequest = {
        name: 'Existing Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      service.createStack(request).subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(409);
          expect(error.message).toBe('Conflict. The resource already exists.');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.flush({ error: 'Stack already exists' }, { status: 409, statusText: 'Conflict' });
    });
  });

  describe('updateStack', () => {
    it('should update stack', (done) => {
      const updateRequest = {
        name: 'Updated Name',
        description: 'Updated description',
      };

      service.updateStack('stack-001', updateRequest).subscribe((stack) => {
        expect(stack).toEqual(mockStack);
        done();
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(updateRequest);
      req.flush(mockStack);
    });

    it('should handle unauthorized errors', (done) => {
      service.updateStack('stack-001', { name: 'Test' }).subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(401);
          expect(error.message).toBe('Unauthorized. Please log in.');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
    });
  });

  describe('patchStack', () => {
    it('should patch stack', (done) => {
      const patchRequest = { tags: { newTag: 'value' } };

      service.patchStack('stack-001', patchRequest).subscribe((stack) => {
        expect(stack).toEqual(mockStack);
        done();
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual(patchRequest);
      req.flush(mockStack);
    });

    it('should handle forbidden errors', (done) => {
      service.patchStack('stack-001', {}).subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(403);
          expect(error.message).toBe('Forbidden. You do not have permission.');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      req.flush('Forbidden', { status: 403, statusText: 'Forbidden' });
    });
  });

  describe('deleteStack', () => {
    it('should delete stack', (done) => {
      service.deleteStack('stack-001').subscribe(() => {
        done();
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });

    it('should handle rate limit errors', (done) => {
      service.deleteStack('stack-001').subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.status).toBe(429);
          expect(error.message).toBe('Too many requests. Please try again later.');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      req.flush('Too Many Requests', { status: 429, statusText: 'Too Many Requests' });
    });
  });

  describe('Mock API Integration', () => {
    it('should use mock API when configured', (done) => {
      configService.updateConfig({ useMockAPI: true });

      service.getStacks().subscribe((response) => {
        expect(response.stacks).toBeDefined();
        done();
      });

      // No HTTP request should be made
      httpMock.expectNone('https://api.example.com/stacks');
    });

    it('should switch between real and mock API', (done) => {
      configService.updateConfig({ useMockAPI: true });

      service.getStacks().subscribe(() => {
        httpMock.expectNone('https://api.example.com/stacks');

        configService.updateConfig({ useMockAPI: false });

        service.getStacks().subscribe(() => done());
        const req = httpMock.expectOne('https://api.example.com/stacks');
        req.flush({ stacks: [], total: 0, page: 1, pageSize: 10 });
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle network errors', (done) => {
      service.getStacks().subscribe({
        next: () => fail('Should have failed'),
        error: (error) => {
          expect(error.message).toContain('Network error');
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.error(new ProgressEvent('error'));
    });

    it('should log errors when logging is enabled', (done) => {
      spyOn(console, 'error');
      configService.updateConfig({ enableLogging: true });

      service.getStacks().subscribe({
        next: () => fail('Should have failed'),
        error: () => {
          expect(console.error).toHaveBeenCalled();
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.flush('Error', { status: 500, statusText: 'Internal Server Error' });
    });

    it('should not log when logging is disabled', (done) => {
      spyOn(console, 'error');
      configService.updateConfig({ enableLogging: false });

      service.getStacks().subscribe({
        next: () => fail('Should have failed'),
        error: () => {
          expect(console.error).not.toHaveBeenCalled();
          done();
        },
      });

      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.flush('Error', { status: 500, statusText: 'Internal Server Error' });
    });
  });
});
