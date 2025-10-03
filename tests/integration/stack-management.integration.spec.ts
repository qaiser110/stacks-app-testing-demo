// tests/integration/stack-management.integration.spec.ts
import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { StackApiService } from '../../src/app/core/services/stack-api.service';
import { StackStateService } from '../../src/app/features/stacks/services/stack-state.service';
import { ConfigurationService } from '../../src/app/core/config/configuration.service';
import {
  Stack,
  StackStatus,
  CreateStackRequest,
  ResourceType,
} from '../../src/app/features/stacks/models/stack.model';

/**
 * Integration tests verify that multiple services work together correctly.
 * These tests use real service instances (not mocks) to test the full flow.
 */
describe('Stack Management Integration', () => {
  let apiService: StackApiService;
  let stateService: StackStateService;
  let configService: ConfigurationService;
  let httpMock: HttpTestingController;

  const mockStack: Stack = {
    id: 'stack-001',
    name: 'Integration Test Stack',
    description: 'Test',
    status: StackStatus.ACTIVE,
    resources: [],
    tags: {},
    owner: 'test@example.com',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    region: 'us-east-1',
    environment: 'development',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [StackApiService, StackStateService, ConfigurationService],
    });

    apiService = TestBed.inject(StackApiService);
    stateService = TestBed.inject(StackStateService);
    configService = TestBed.inject(ConfigurationService);
    httpMock = TestBed.inject(HttpTestingController);

    // Ensure using real API
    configService.updateConfig({ useMockAPI: false });
  });

  afterEach(() => {
    httpMock.verify();
    stateService.reset();
  });

  describe('Complete CRUD Workflow', () => {
    it('should handle full stack lifecycle: create, read, update, delete', async () => {
      // 1. Initial load - should start with empty state
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      initialReq.flush({ stacks: [], total: 0, page: 1, pageSize: 10 });
      await new Promise((resolve) => setTimeout(resolve, 350));

      expect(stateService.stacks()).toEqual([]);
      expect(stateService.total()).toBe(0);

      // 2. CREATE - Add a new stack
      const createRequest: CreateStackRequest = {
        name: 'New Stack',
        description: 'Created in integration test',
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

      const createPromise = stateService.createStack(createRequest);
      const createReq = httpMock.expectOne('https://api.example.com/stacks');
      expect(createReq.request.method).toBe('POST');
      expect(createReq.request.body).toEqual(createRequest);

      const createdStack = { ...mockStack, id: 'stack-new', name: 'New Stack' };
      createReq.flush(createdStack);

      const result = await createPromise;
      expect(result).toEqual(createdStack);
      expect(stateService.stacks()).toContain(createdStack);
      expect(stateService.total()).toBe(1);

      // 3. READ - Load the specific stack
      await stateService.loadStack('stack-new');
      const readReq = httpMock.expectOne('https://api.example.com/stacks/stack-new');
      expect(readReq.request.method).toBe('GET');
      readReq.flush(createdStack);

      expect(stateService.selectedStack()).toEqual(createdStack);

      // 4. UPDATE - Modify the stack
      const updateRequest = {
        name: 'Updated Stack Name',
        description: 'Updated description',
      };

      const updatePromise = stateService.updateStack('stack-new', updateRequest);
      const updateReq = httpMock.expectOne('https://api.example.com/stacks/stack-new');
      expect(updateReq.request.method).toBe('POST');
      expect(updateReq.request.body).toEqual(updateRequest);

      const updatedStack = { ...createdStack, ...updateRequest };
      updateReq.flush(updatedStack);

      await updatePromise;
      expect(stateService.stacks()[0].name).toBe('Updated Stack Name');
      expect(stateService.selectedStack()?.name).toBe('Updated Stack Name');

      // 5. DELETE - Remove the stack
      const deletePromise = stateService.deleteStack('stack-new');
      const deleteReq = httpMock.expectOne('https://api.example.com/stacks/stack-new');
      expect(deleteReq.request.method).toBe('DELETE');
      deleteReq.flush(null);

      const deleteResult = await deletePromise;
      expect(deleteResult).toBe(true);
      expect(stateService.stacks()).not.toContain(updatedStack);
      expect(stateService.selectedStack()).toBeNull();
      expect(stateService.total()).toBe(0);
    });
  });

  describe('Search and Filter Integration', () => {
    it('should apply filters and get filtered results', async () => {
      // Initial load
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      initialReq.flush({
        stacks: [mockStack],
        total: 1,
        page: 1,
        pageSize: 10,
      });
      await new Promise((resolve) => setTimeout(resolve, 350));

      // Apply search filter
      stateService.setSearch('production');
      await new Promise((resolve) => setTimeout(resolve, 350));

      const searchReq = httpMock.expectOne(
        (req) => req.url === 'https://api.example.com/stacks' && req.params.has('search')
      );
      expect(searchReq.request.params.get('search')).toBe('production');

      const productionStack = {
        ...mockStack,
        name: 'Production Stack',
        environment: 'production' as const,
      };
      searchReq.flush({
        stacks: [productionStack],
        total: 1,
        page: 1,
        pageSize: 10,
      });

      expect(stateService.stacks()[0].name).toBe('Production Stack');

      // Apply status filter
      stateService.setFilters({ status: StackStatus.ACTIVE });
      await new Promise((resolve) => setTimeout(resolve, 350));

      const filterReq = httpMock.expectOne(
        (req) =>
          req.url === 'https://api.example.com/stacks' && req.params.get('status') === 'ACTIVE'
      );
      filterReq.flush({
        stacks: [productionStack],
        total: 1,
        page: 1,
        pageSize: 10,
      });
    });
  });

  describe('Pagination Integration', () => {
    it('should navigate through pages', async () => {
      // Initial load - page 1
      let page1Req = httpMock.expectOne('https://api.example.com/stacks');
      const stack1 = { ...mockStack, id: 'stack-001', name: 'Stack 1' };
      page1Req.flush({
        stacks: [stack1],
        total: 30,
        page: 1,
        pageSize: 10,
      });
      await new Promise((resolve) => setTimeout(resolve, 350));

      expect(stateService.currentPage()).toBe(1);
      expect(stateService.totalPages()).toBe(3);

      // Navigate to page 2
      stateService.setPage(2);
      await new Promise((resolve) => setTimeout(resolve, 350));

      const page2Req = httpMock.expectOne(
        (req) => req.url === 'https://api.example.com/stacks' && req.params.get('page') === '2'
      );
      const stack2 = { ...mockStack, id: 'stack-002', name: 'Stack 2' };
      page2Req.flush({
        stacks: [stack2],
        total: 30,
        page: 2,
        pageSize: 10,
      });

      expect(stateService.currentPage()).toBe(2);
      expect(stateService.stacks()[0].name).toBe('Stack 2');

      // Navigate to page 3
      stateService.setPage(3);
      await new Promise((resolve) => setTimeout(resolve, 350));

      const page3Req = httpMock.expectOne(
        (req) => req.url === 'https://api.example.com/stacks' && req.params.get('page') === '3'
      );
      const stack3 = { ...mockStack, id: 'stack-003', name: 'Stack 3' };
      page3Req.flush({
        stacks: [stack3],
        total: 30,
        page: 3,
        pageSize: 10,
      });

      expect(stateService.currentPage()).toBe(3);
      expect(stateService.stacks()[0].name).toBe('Stack 3');
    });

    it('should reset page when applying filters', async () => {
      // Initial load
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      initialReq.flush({ stacks: [mockStack], total: 30, page: 1, pageSize: 10 });
      await new Promise((resolve) => setTimeout(resolve, 350));

      // Go to page 3
      stateService.setPage(3);
      await new Promise((resolve) => setTimeout(resolve, 350));
      let page3Req = httpMock.expectOne((req) => req.params.get('page') === '3');
      page3Req.flush({ stacks: [mockStack], total: 30, page: 3, pageSize: 10 });

      // Apply search (should reset to page 1)
      stateService.setSearch('test');
      await new Promise((resolve) => setTimeout(resolve, 350));

      const searchReq = httpMock.expectOne(
        (req) => req.params.get('search') === 'test' && req.params.get('page') === '1'
      );
      searchReq.flush({ stacks: [mockStack], total: 5, page: 1, pageSize: 10 });

      expect(stateService.currentPage()).toBe(1);
    });
  });

  describe('Error Recovery Integration', () => {
    it('should recover from transient errors with retry', async () => {
      // Initial load fails twice, then succeeds
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      initialReq.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

      await new Promise((resolve) => setTimeout(resolve, 1100));
      let retry1 = httpMock.expectOne('https://api.example.com/stacks');
      retry1.flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

      await new Promise((resolve) => setTimeout(resolve, 2100));
      let retry2 = httpMock.expectOne('https://api.example.com/stacks');
      retry2.flush({ stacks: [mockStack], total: 1, page: 1, pageSize: 10 });

      // Should eventually succeed
      expect(stateService.stacks()).toContain(mockStack);
      expect(stateService.error()).toBeNull();
    });

    it('should handle errors and allow recovery', async () => {
      // Initial successful load
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      initialReq.flush({ stacks: [mockStack], total: 1, page: 1, pageSize: 10 });
      await new Promise((resolve) => setTimeout(resolve, 350));

      // Create fails
      const createRequest: CreateStackRequest = {
        name: 'Test',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      const createPromise = stateService.createStack(createRequest);
      const createReq = httpMock.expectOne('https://api.example.com/stacks');
      createReq.flush('Validation Error', { status: 422, statusText: 'Unprocessable Entity' });

      const result = await createPromise;
      expect(result).toBeNull();
      expect(stateService.error()).toContain('Failed to create stack');

      // Clear error
      stateService.clearError();
      expect(stateService.error()).toBeNull();

      // Try again and succeed
      const retryPromise = stateService.createStack(createRequest);
      const retryReq = httpMock.expectOne('https://api.example.com/stacks');
      const newStack = { ...mockStack, id: 'stack-new' };
      retryReq.flush(newStack);

      const retryResult = await retryPromise;
      expect(retryResult).toEqual(newStack);
      expect(stateService.error()).toBeNull();
    });
  });

  describe('Configuration Integration', () => {
    it('should respect configuration changes', async () => {
      // Switch to mock API
      configService.updateConfig({ useMockAPI: true });

      // Should not make HTTP requests
      stateService.load();
      await new Promise((resolve) => setTimeout(resolve, 600));

      httpMock.expectNone('https://api.example.com/stacks');

      // Switch back to real API
      configService.updateConfig({ useMockAPI: false });

      stateService.refresh();
      const req = httpMock.expectOne('https://api.example.com/stacks');
      req.flush({ stacks: [mockStack], total: 1, page: 1, pageSize: 10 });
    });

    it('should use updated API URL', async () => {
      configService.updateConfig({ apiUrl: 'https://new-api.example.com' });

      stateService.load();

      const req = httpMock.expectOne('https://new-api.example.com/stacks');
      req.flush({ stacks: [], total: 0, page: 1, pageSize: 10 });
    });
  });

  describe('Complex Workflow Integration', () => {
    it('should handle multiple concurrent operations', async () => {
      // Initial load
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      const stack1 = { ...mockStack, id: 'stack-001' };
      const stack2 = { ...mockStack, id: 'stack-002' };
      initialReq.flush({
        stacks: [stack1, stack2],
        total: 2,
        page: 1,
        pageSize: 10,
      });
      await new Promise((resolve) => setTimeout(resolve, 350));

      // Load specific stack
      const loadPromise = stateService.loadStack('stack-001');
      const loadReq = httpMock.expectOne('https://api.example.com/stacks/stack-001');
      loadReq.flush(stack1);
      await loadPromise;

      // Update while another stack is selected
      const updatePromise = stateService.updateStack('stack-002', { name: 'Updated Stack 2' });
      const updateReq = httpMock.expectOne('https://api.example.com/stacks/stack-002');
      const updatedStack2 = { ...stack2, name: 'Updated Stack 2' };
      updateReq.flush(updatedStack2);
      await updatePromise;

      // Verify selected stack unchanged, but list updated
      expect(stateService.selectedStack()?.id).toBe('stack-001');
      expect(stateService.stacks().find((s) => s.id === 'stack-002')?.name).toBe('Updated Stack 2');
    });

    it('should handle rapid filter changes with debouncing', async () => {
      // Initial load
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      initialReq.flush({ stacks: [mockStack], total: 1, page: 1, pageSize: 10 });
      await new Promise((resolve) => setTimeout(resolve, 350));

      // Rapid filter changes
      stateService.setSearch('a');
      stateService.setSearch('ab');
      stateService.setSearch('abc');

      // Wait for debounce
      await new Promise((resolve) => setTimeout(resolve, 350));

      // Should only make one request with final value
      const requests = httpMock.match((req) => req.params.has('search'));
      expect(requests.length).toBe(1);
      expect(requests[0].request.params.get('search')).toBe('abc');
      requests[0].flush({ stacks: [], total: 0, page: 1, pageSize: 10 });
    });
  });

  describe('Data Consistency', () => {
    it('should maintain data consistency across operations', async () => {
      // Initial load with 3 stacks
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      const stacks = [
        { ...mockStack, id: 'stack-001', name: 'Stack 1' },
        { ...mockStack, id: 'stack-002', name: 'Stack 2' },
        { ...mockStack, id: 'stack-003', name: 'Stack 3' },
      ];
      initialReq.flush({ stacks, total: 3, page: 1, pageSize: 10 });
      await new Promise((resolve) => setTimeout(resolve, 350));

      expect(stateService.total()).toBe(3);
      expect(stateService.stacks().length).toBe(3);

      // Create new stack
      const createRequest: CreateStackRequest = {
        name: 'Stack 4',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      const createPromise = stateService.createStack(createRequest);
      const createReq = httpMock.expectOne('https://api.example.com/stacks');
      const newStack = { ...mockStack, id: 'stack-004', name: 'Stack 4' };
      createReq.flush(newStack);
      await createPromise;

      // Total should increment
      expect(stateService.total()).toBe(4);
      expect(stateService.stacks().length).toBe(4);
      expect(stateService.stacks()[0].id).toBe('stack-004'); // New stack at beginning

      // Delete stack
      const deletePromise = stateService.deleteStack('stack-002');
      const deleteReq = httpMock.expectOne('https://api.example.com/stacks/stack-002');
      deleteReq.flush(null);
      await deletePromise;

      // Total should decrement
      expect(stateService.total()).toBe(3);
      expect(stateService.stacks().length).toBe(3);
      expect(stateService.stacks().find((s) => s.id === 'stack-002')).toBeUndefined();
    });

    it('should preserve state during failed operations', async () => {
      // Initial load
      let initialReq = httpMock.expectOne('https://api.example.com/stacks');
      const stacks = [mockStack];
      initialReq.flush({ stacks, total: 1, page: 1, pageSize: 10 });
      await new Promise((resolve) => setTimeout(resolve, 350));

      const initialState = {
        stacks: [...stateService.stacks()],
        total: stateService.total(),
      };

      // Failed create
      const createRequest: CreateStackRequest = {
        name: 'Test',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      const createPromise = stateService.createStack(createRequest);
      const createReq = httpMock.expectOne('https://api.example.com/stacks');
      createReq.flush('Error', { status: 500, statusText: 'Internal Server Error' });
      await createPromise;

      // State should remain unchanged (except error)
      expect(stateService.stacks()).toEqual(initialState.stacks);
      expect(stateService.total()).toBe(initialState.total);
      expect(stateService.error()).toBeTruthy();
    });
  });
});
