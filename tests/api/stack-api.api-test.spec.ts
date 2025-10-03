// tests/api/stack-api.api-test.spec.ts
/**
 * API Integration Tests
 * These tests verify the actual REST API endpoints
 * Run against a test backend or using tools like MSW (Mock Service Worker)
 */

import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { TestBed } from '@angular/core/testing';
import { HttpClientModule } from '@angular/common/http';
import { StackApiService } from '../../src/app/core/services/stack-api.service';
import { ConfigurationService } from '../../src/app/core/config/configuration.service';
import {
  Stack,
  StackStatus,
  CreateStackRequest,
  ResourceType,
} from '../../src/app/features/stacks/models/stack.model';

describe('Stack API Tests', () => {
  let apiService: StackApiService;
  let configService: ConfigurationService;
  const API_URL = 'https://api.example.com';

  const mockStack: Stack = {
    id: 'stack-001',
    name: 'Test Stack',
    description: 'API Test',
    status: StackStatus.ACTIVE,
    resources: [],
    tags: {},
    owner: 'test@example.com',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    region: 'us-east-1',
    environment: 'development',
  };

  // Setup MSW server
  const server = setupServer();

  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientModule],
      providers: [StackApiService, ConfigurationService],
    });

    apiService = TestBed.inject(StackApiService);
    configService = TestBed.inject(ConfigurationService);
    configService.updateConfig({ useMockAPI: false, apiUrl: API_URL });
  });

  describe('GET /stacks', () => {
    it('should return list of stacks with 200 status', async () => {
      const mockResponse = {
        stacks: [mockStack],
        total: 1,
        page: 1,
        pageSize: 10,
      };

      server.use(
        http.get(`${API_URL}/stacks`, () => {
          return HttpResponse.json(mockResponse, { status: 200 });
        })
      );

      const response = await apiService.getStacks().toPromise();
      expect(response).toEqual(mockResponse);
      expect(response?.stacks.length).toBe(1);
    });

    it('should handle query parameters correctly', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, ({ request }) => {
          const url = new URL(request.url);
          const page = url.searchParams.get('page');
          const pageSize = url.searchParams.get('pageSize');
          const status = url.searchParams.get('status');

          expect(page).toBe('2');
          expect(pageSize).toBe('20');
          expect(status).toBe('ACTIVE');

          return HttpResponse.json({
            stacks: [mockStack],
            total: 1,
            page: 2,
            pageSize: 20,
          });
        })
      );

      await apiService
        .getStacks({
          page: 2,
          pageSize: 20,
          status: StackStatus.ACTIVE,
        })
        .toPromise();
    });

    it('should handle 500 server error', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, () => {
          return HttpResponse.json({ error: 'Internal Server Error' }, { status: 500 });
        })
      );

      try {
        await apiService.getStacks().toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(500);
        expect(error.message).toContain('Server error');
      }
    });

    it('should handle network timeout', async () => {
      configService.updateConfig({ apiTimeout: 100 });

      server.use(
        http.get(`${API_URL}/stacks`, async () => {
          await new Promise((resolve) => setTimeout(resolve, 200));
          return HttpResponse.json({ stacks: [] });
        })
      );

      try {
        await apiService.getStacks().toPromise();
        fail('Should have timed out');
      } catch (error: any) {
        expect(error.name).toBe('TimeoutError');
      }
    }, 10000);

    it('should handle empty result set', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, () => {
          return HttpResponse.json({
            stacks: [],
            total: 0,
            page: 1,
            pageSize: 10,
          });
        })
      );

      const response = await apiService.getStacks().toPromise();
      expect(response?.stacks).toEqual([]);
      expect(response?.total).toBe(0);
    });

    it('should include proper headers', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, ({ request }) => {
          expect(request.headers.get('Accept')).toContain('application/json');
          return HttpResponse.json({ stacks: [], total: 0, page: 1, pageSize: 10 });
        })
      );

      await apiService.getStacks().toPromise();
    });
  });

  describe('GET /stacks/{id}', () => {
    it('should return single stack with 200 status', async () => {
      server.use(
        http.get(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json(mockStack, { status: 200 });
        })
      );

      const response = await apiService.getStack('stack-001').toPromise();
      expect(response).toEqual(mockStack);
      expect(response?.id).toBe('stack-001');
    });

    it('should handle 404 not found', async () => {
      server.use(
        http.get(`${API_URL}/stacks/non-existent`, () => {
          return HttpResponse.json({ error: 'Stack not found' }, { status: 404 });
        })
      );

      try {
        await apiService.getStack('non-existent').toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(404);
        expect(error.message).toBe('Resource not found.');
      }
    });

    it('should handle malformed response', async () => {
      server.use(
        http.get(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json({ invalid: 'data' });
        })
      );

      const response = await apiService.getStack('stack-001').toPromise();
      // Should still return the response even if structure is unexpected
      expect(response).toBeDefined();
    });
  });

  describe('POST /stacks', () => {
    it('should create stack with 201 status', async () => {
      const createRequest: CreateStackRequest = {
        name: 'New Stack',
        description: 'Created via API test',
        resources: [
          {
            type: ResourceType.EC2,
            name: 'test-instance',
            configuration: { instanceType: 't3.micro' },
          },
        ],
        region: 'us-east-1',
        environment: 'development',
      };

      const createdStack = { ...mockStack, id: 'stack-new', name: 'New Stack' };

      server.use(
        http.post(`${API_URL}/stacks`, async ({ request }) => {
          const body = await request.json();
          expect(body).toEqual(createRequest);
          return HttpResponse.json(createdStack, { status: 201 });
        })
      );

      const response = await apiService.createStack(createRequest).toPromise();
      expect(response?.name).toBe('New Stack');
      expect(response?.id).toBe('stack-new');
    });

    it('should handle 422 validation error', async () => {
      const invalidRequest: CreateStackRequest = {
        name: '', // Invalid: empty name
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      server.use(
        http.post(`${API_URL}/stacks`, () => {
          return HttpResponse.json(
            {
              error: 'Validation failed',
              details: { name: 'Name is required' },
            },
            { status: 422 }
          );
        })
      );

      try {
        await apiService.createStack(invalidRequest).toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(422);
        expect(error.message).toBe('Validation error. Please check your input.');
      }
    });

    it('should handle 409 conflict error', async () => {
      const createRequest: CreateStackRequest = {
        name: 'Existing Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      server.use(
        http.post(`${API_URL}/stacks`, () => {
          return HttpResponse.json(
            { error: 'Stack with this name already exists' },
            { status: 409 }
          );
        })
      );

      try {
        await apiService.createStack(createRequest).toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(409);
        expect(error.message).toBe('Conflict. The resource already exists.');
      }
    });

    it('should send correct content type', async () => {
      const createRequest: CreateStackRequest = {
        name: 'Test',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      server.use(
        http.post(`${API_URL}/stacks`, ({ request }) => {
          expect(request.headers.get('Content-Type')).toContain('application/json');
          return HttpResponse.json(mockStack);
        })
      );

      await apiService.createStack(createRequest).toPromise();
    });
  });

  describe('POST /stacks/{id} (Update)', () => {
    it('should update stack with 200 status', async () => {
      const updateRequest = {
        name: 'Updated Name',
        description: 'Updated description',
      };

      const updatedStack = { ...mockStack, ...updateRequest };

      server.use(
        http.post(`${API_URL}/stacks/stack-001`, async ({ request }) => {
          const body = await request.json();
          expect(body).toEqual(updateRequest);
          return HttpResponse.json(updatedStack, { status: 200 });
        })
      );

      const response = await apiService.updateStack('stack-001', updateRequest).toPromise();
      expect(response?.name).toBe('Updated Name');
    });

    it('should handle 401 unauthorized', async () => {
      server.use(
        http.post(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json({ error: 'Unauthorized' }, { status: 401 });
        })
      );

      try {
        await apiService.updateStack('stack-001', { name: 'Test' }).toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(401);
        expect(error.message).toBe('Unauthorized. Please log in.');
      }
    });

    it('should handle 403 forbidden', async () => {
      server.use(
        http.post(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json({ error: 'Forbidden' }, { status: 403 });
        })
      );

      try {
        await apiService.updateStack('stack-001', { name: 'Test' }).toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(403);
        expect(error.message).toBe('Forbidden. You do not have permission.');
      }
    });
  });

  describe('PATCH /stacks/{id}', () => {
    it('should patch stack with 200 status', async () => {
      const patchRequest = { tags: { newTag: 'value' } };
      const patchedStack = {
        ...mockStack,
        tags: { ...mockStack.tags, newTag: 'value' },
      };

      server.use(
        http.patch(`${API_URL}/stacks/stack-001`, async ({ request }) => {
          const body = await request.json();
          expect(body).toEqual(patchRequest);
          return HttpResponse.json(patchedStack, { status: 200 });
        })
      );

      const response = await apiService.patchStack('stack-001', patchRequest).toPromise();
      expect(response?.tags.newTag).toBe('value');
    });

    it('should handle partial updates', async () => {
      const patchRequest = { status: StackStatus.UPDATING };

      server.use(
        http.patch(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json({
            ...mockStack,
            status: StackStatus.UPDATING,
          });
        })
      );

      const response = await apiService.patchStack('stack-001', patchRequest).toPromise();
      expect(response?.status).toBe(StackStatus.UPDATING);
      expect(response?.name).toBe(mockStack.name); // Unchanged
    });
  });

  describe('DELETE /stacks/{id}', () => {
    it('should delete stack with 204 status', async () => {
      server.use(
        http.delete(`${API_URL}/stacks/stack-001`, () => {
          return new HttpResponse(null, { status: 204 });
        })
      );

      const response = await apiService.deleteStack('stack-001').toPromise();
      expect(response).toBeUndefined();
    });

    it('should handle 404 when deleting non-existent stack', async () => {
      server.use(
        http.delete(`${API_URL}/stacks/non-existent`, () => {
          return HttpResponse.json({ error: 'Stack not found' }, { status: 404 });
        })
      );

      try {
        await apiService.deleteStack('non-existent').toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(404);
      }
    });

    it('should handle 429 rate limit', async () => {
      server.use(
        http.delete(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json(
            { error: 'Too many requests' },
            { status: 429, headers: { 'Retry-After': '60' } }
          );
        })
      );

      try {
        await apiService.deleteStack('stack-001').toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.status).toBe(429);
        expect(error.message).toBe('Too many requests. Please try again later.');
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle network errors', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, () => {
          return HttpResponse.error();
        })
      );

      try {
        await apiService.getStacks().toPromise();
        fail('Should have thrown error');
      } catch (error: any) {
        expect(error.message).toContain('Network error');
      }
    });

    it('should handle malformed JSON', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, () => {
          return new HttpResponse('invalid json{', {
            headers: { 'Content-Type': 'application/json' },
          });
        })
      );

      try {
        await apiService.getStacks().toPromise();
        fail('Should have thrown error');
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should retry on 503 service unavailable', async () => {
      let attemptCount = 0;

      server.use(
        http.get(`${API_URL}/stacks`, () => {
          attemptCount++;
          if (attemptCount < 3) {
            return HttpResponse.json({ error: 'Service unavailable' }, { status: 503 });
          }
          return HttpResponse.json({
            stacks: [mockStack],
            total: 1,
            page: 1,
            pageSize: 10,
          });
        })
      );

      const response = await apiService.getStacks().toPromise();
      expect(attemptCount).toBeGreaterThan(1);
      expect(response?.stacks).toEqual([mockStack]);
    }, 15000);
  });

  describe('Response Validation', () => {
    it('should validate response structure', async () => {
      server.use(
        http.get(`${API_URL}/stacks`, () => {
          return HttpResponse.json({
            stacks: [mockStack],
            total: 1,
            page: 1,
            pageSize: 10,
          });
        })
      );

      const response = await apiService.getStacks().toPromise();

      // Validate structure
      expect(response).toHaveProperty('stacks');
      expect(response).toHaveProperty('total');
      expect(response).toHaveProperty('page');
      expect(response).toHaveProperty('pageSize');
      expect(Array.isArray(response?.stacks)).toBe(true);
    });

    it('should validate stack object structure', async () => {
      server.use(
        http.get(`${API_URL}/stacks/stack-001`, () => {
          return HttpResponse.json(mockStack);
        })
      );

      const stack = await apiService.getStack('stack-001').toPromise();

      // Validate required fields
      expect(stack).toHaveProperty('id');
      expect(stack).toHaveProperty('name');
      expect(stack).toHaveProperty('status');
      expect(stack).toHaveProperty('environment');
      expect(stack).toHaveProperty('resources');
    });
  });
});
