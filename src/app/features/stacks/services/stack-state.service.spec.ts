// src/app/features/stacks/services/stack-state.service.spec.ts
import { TestBed, fakeAsync, tick, flush } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { StackStateService } from './stack-state.service';
import { StackApiService } from '../../../core/services/stack-api.service';
import { Stack, StackStatus, CreateStackRequest } from '../models/stack.model';

describe('StackStateService', () => {
  let service: StackStateService;
  let apiService: jasmine.SpyObj<StackApiService>;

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

  const mockListResponse = {
    stacks: [mockStack],
    total: 1,
    page: 1,
    pageSize: 10,
  };

  beforeEach(() => {
    const apiServiceSpy = jasmine.createSpyObj('StackApiService', [
      'getStacks',
      'getStack',
      'createStack',
      'updateStack',
      'patchStack',
      'deleteStack',
    ]);

    TestBed.configureTestingModule({
      providers: [StackStateService, { provide: StackApiService, useValue: apiServiceSpy }],
    });

    service = TestBed.inject(StackStateService);
    apiService = TestBed.inject(StackApiService) as jasmine.SpyObj<StackApiService>;

    // Default mock implementation
    apiService.getStacks.and.returnValue(of(mockListResponse));
  });

  describe('Initialization', () => {
    it('should be created', () => {
      expect(service).toBeTruthy();
    });

    it('should load stacks on initialization', fakeAsync(() => {
      tick(300); // Wait for debounce
      expect(apiService.getStacks).toHaveBeenCalled();
    }));

    it('should have initial state', () => {
      expect(service.stacks()).toEqual([]);
      expect(service.selectedStack()).toBeNull();
      expect(service.loading()).toBe(false);
      expect(service.error()).toBeNull();
    });

    it('should update state after loading', fakeAsync(() => {
      tick(300);
      expect(service.stacks()).toEqual([mockStack]);
      expect(service.total()).toBe(1);
      expect(service.currentPage()).toBe(1);
    }));
  });

  describe('Computed Signals', () => {
    it('should compute hasStacks correctly', fakeAsync(() => {
      tick(300);
      expect(service.hasStacks()).toBe(true);

      service.reset();
      apiService.getStacks.and.returnValue(
        of({
          stacks: [],
          total: 0,
          page: 1,
          pageSize: 10,
        })
      );
      service.load();
      tick(300);

      expect(service.hasStacks()).toBe(false);
    }));

    it('should compute totalPages correctly', fakeAsync(() => {
      apiService.getStacks.and.returnValue(
        of({
          stacks: [mockStack],
          total: 25,
          page: 1,
          pageSize: 10,
        })
      );
      service.load();
      tick(300);

      expect(service.totalPages()).toBe(3);
    }));

    it('should compute isEmpty correctly', fakeAsync(() => {
      apiService.getStacks.and.returnValue(
        of({
          stacks: [],
          total: 0,
          page: 1,
          pageSize: 10,
        })
      );
      service.load();
      tick(300);

      expect(service.isEmpty()).toBe(true);
      expect(service.loading()).toBe(false);
    }));
  });

  describe('Query Parameters', () => {
    it('should update query parameters', fakeAsync(() => {
      service.updateQueryParams({ page: 2, pageSize: 20 });
      tick(300);

      expect(apiService.getStacks).toHaveBeenCalledWith(
        jasmine.objectContaining({ page: 2, pageSize: 20 })
      );
    }));

    it('should debounce query parameter updates', fakeAsync(() => {
      apiService.getStacks.calls.reset();

      service.updateQueryParams({ page: 2 });
      service.updateQueryParams({ page: 3 });
      service.updateQueryParams({ page: 4 });

      tick(299); // Just before debounce completes
      expect(apiService.getStacks).not.toHaveBeenCalled();

      tick(1); // Complete debounce
      expect(apiService.getStacks).toHaveBeenCalledTimes(1);
      expect(apiService.getStacks).toHaveBeenCalledWith(jasmine.objectContaining({ page: 4 }));
    }));

    it('should set search query', fakeAsync(() => {
      service.setSearch('test query');
      tick(300);

      expect(apiService.getStacks).toHaveBeenCalledWith(
        jasmine.objectContaining({ search: 'test query', page: 1 })
      );
    }));

    it('should reset page when setting search', fakeAsync(() => {
      service.setPage(3);
      tick(300);

      service.setSearch('test');
      tick(300);

      const lastCall = apiService.getStacks.calls.mostRecent();
      expect(lastCall.args[0]).toEqual(jasmine.objectContaining({ page: 1 }));
    }));

    it('should set sorting', fakeAsync(() => {
      service.setSorting('name', 'asc');
      tick(300);

      expect(apiService.getStacks).toHaveBeenCalledWith(
        jasmine.objectContaining({ sortBy: 'name', sortOrder: 'asc' })
      );
    }));

    it('should set filters', fakeAsync(() => {
      service.setFilters({ status: StackStatus.ACTIVE, environment: 'production' });
      tick(300);

      expect(apiService.getStacks).toHaveBeenCalledWith(
        jasmine.objectContaining({
          status: StackStatus.ACTIVE,
          environment: 'production',
          page: 1,
        })
      );
    }));
  });

  describe('Loading States', () => {
    it('should set loading to true while fetching', fakeAsync(() => {
      service.load();
      expect(service.loading()).toBe(true);

      tick(300);
      expect(service.loading()).toBe(false);
    }));

    it('should set loading to false on error', fakeAsync(() => {
      apiService.getStacks.and.returnValue(throwError(() => ({ message: 'Error' })));

      service.load();
      expect(service.loading()).toBe(true);

      tick(300);
      expect(service.loading()).toBe(false);
      expect(service.error()).toBe('Error');
    }));
  });

  describe('Load Stack', () => {
    it('should load specific stack', async () => {
      apiService.getStack.and.returnValue(of(mockStack));

      await service.loadStack('stack-001');

      expect(service.selectedStack()).toEqual(mockStack);
      expect(apiService.getStack).toHaveBeenCalledWith('stack-001');
    });

    it('should handle load stack error', async () => {
      apiService.getStack.and.returnValue(throwError(() => ({ message: 'Stack not found' })));

      await service.loadStack('non-existent');

      expect(service.selectedStack()).toBeNull();
      expect(service.error()).toBe('Stack not found');
    });

    it('should clear previous errors on successful load', async () => {
      // First, cause an error
      apiService.getStack.and.returnValue(throwError(() => ({ message: 'Error' })));
      await service.loadStack('stack-001');
      expect(service.error()).toBe('Error');

      // Then succeed
      apiService.getStack.and.returnValue(of(mockStack));
      await service.loadStack('stack-001');
      expect(service.error()).toBeNull();
    });
  });

  describe('Create Stack', () => {
    it('should create new stack', async () => {
      const request: CreateStackRequest = {
        name: 'New Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      const newStack = { ...mockStack, id: 'stack-002', name: 'New Stack' };
      apiService.createStack.and.returnValue(of(newStack));

      const result = await service.createStack(request);

      expect(result).toEqual(newStack);
      expect(service.stacks()).toContain(newStack);
      expect(service.total()).toBe(2);
    });

    it('should add new stack to beginning of list', async () => {
      const request: CreateStackRequest = {
        name: 'New Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      const newStack = { ...mockStack, id: 'stack-002' };
      apiService.createStack.and.returnValue(of(newStack));

      // Wait for initial load
      await new Promise((resolve) => setTimeout(resolve, 300));

      await service.createStack(request);

      expect(service.stacks()[0].id).toBe('stack-002');
    });

    it('should handle create stack error', async () => {
      const request: CreateStackRequest = {
        name: 'New Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      apiService.createStack.and.returnValue(throwError(() => ({ message: 'Creation failed' })));

      const result = await service.createStack(request);

      expect(result).toBeNull();
      expect(service.error()).toBe('Creation failed');
    });
  });

  describe('Update Stack', () => {
    it('should update existing stack', async () => {
      const updatedStack = { ...mockStack, name: 'Updated Name' };
      apiService.updateStack.and.returnValue(of(updatedStack));

      // Wait for initial load
      await new Promise((resolve) => setTimeout(resolve, 300));

      const result = await service.updateStack('stack-001', { name: 'Updated Name' });

      expect(result).toEqual(updatedStack);
      expect(service.stacks()[0].name).toBe('Updated Name');
    });

    it('should update selected stack if it matches', async () => {
      apiService.getStack.and.returnValue(of(mockStack));
      await service.loadStack('stack-001');

      const updatedStack = { ...mockStack, name: 'Updated' };
      apiService.updateStack.and.returnValue(of(updatedStack));

      await service.updateStack('stack-001', { name: 'Updated' });

      expect(service.selectedStack()?.name).toBe('Updated');
    });

    it('should not update unrelated selected stack', async () => {
      const otherStack = { ...mockStack, id: 'stack-002' };
      apiService.getStack.and.returnValue(of(otherStack));
      await service.loadStack('stack-002');

      const updatedStack = { ...mockStack, name: 'Updated' };
      apiService.updateStack.and.returnValue(of(updatedStack));

      await service.updateStack('stack-001', { name: 'Updated' });

      expect(service.selectedStack()?.id).toBe('stack-002');
    });

    it('should handle update error', async () => {
      apiService.updateStack.and.returnValue(throwError(() => ({ message: 'Update failed' })));

      const result = await service.updateStack('stack-001', {});

      expect(result).toBeNull();
      expect(service.error()).toBe('Update failed');
    });
  });

  describe('Patch Stack', () => {
    it('should patch stack', async () => {
      const patchedStack = { ...mockStack, tags: { newTag: 'value' } };
      apiService.patchStack.and.returnValue(of(patchedStack));

      // Wait for initial load
      await new Promise((resolve) => setTimeout(resolve, 300));

      const result = await service.patchStack('stack-001', { tags: { newTag: 'value' } });

      expect(result).toEqual(patchedStack);
      expect(service.stacks()[0].tags).toEqual({ newTag: 'value' });
    });

    it('should handle patch error', async () => {
      apiService.patchStack.and.returnValue(throwError(() => ({ message: 'Patch failed' })));

      const result = await service.patchStack('stack-001', {});

      expect(result).toBeNull();
      expect(service.error()).toBe('Patch failed');
    });
  });

  describe('Delete Stack', () => {
    it('should delete stack', async () => {
      apiService.deleteStack.and.returnValue(of(void 0));

      // Wait for initial load
      await new Promise((resolve) => setTimeout(resolve, 300));

      const result = await service.deleteStack('stack-001');

      expect(result).toBe(true);
      expect(service.stacks()).not.toContain(mockStack);
      expect(service.total()).toBe(0);
    });

    it('should clear selected stack if it matches deleted stack', async () => {
      apiService.getStack.and.returnValue(of(mockStack));
      await service.loadStack('stack-001');
      expect(service.selectedStack()).toEqual(mockStack);

      apiService.deleteStack.and.returnValue(of(void 0));
      await service.deleteStack('stack-001');

      expect(service.selectedStack()).toBeNull();
    });

    it('should not clear unrelated selected stack', async () => {
      const otherStack = { ...mockStack, id: 'stack-002' };
      apiService.getStack.and.returnValue(of(otherStack));
      await service.loadStack('stack-002');

      apiService.deleteStack.and.returnValue(of(void 0));
      await service.deleteStack('stack-001');

      expect(service.selectedStack()?.id).toBe('stack-002');
    });

    it('should handle delete error', async () => {
      apiService.deleteStack.and.returnValue(throwError(() => ({ message: 'Delete failed' })));

      const result = await service.deleteStack('stack-001');

      expect(result).toBe(false);
      expect(service.error()).toBe('Delete failed');
    });
  });

  describe('Utility Methods', () => {
    it('should clear selected stack', () => {
      apiService.getStack.and.returnValue(of(mockStack));
      service.loadStack('stack-001');

      service.clearSelectedStack();
      expect(service.selectedStack()).toBeNull();
    });

    it('should clear error', fakeAsync(() => {
      apiService.getStacks.and.returnValue(throwError(() => ({ message: 'Error' })));
      service.load();
      tick(300);

      expect(service.error()).toBe('Error');

      service.clearError();
      expect(service.error()).toBeNull();
    }));

    it('should refresh without debounce', fakeAsync(() => {
      apiService.getStacks.calls.reset();

      service.refresh();

      // No debounce delay
      expect(apiService.getStacks).toHaveBeenCalled();
    }));
  });

  describe('Reset', () => {
    it('should reset to initial state', fakeAsync(() => {
      // Modify state
      service.setPage(3);
      service.setSearch('test');
      tick(300);

      // Reset
      service.reset();

      expect(service.stacks()).toEqual([]);
      expect(service.selectedStack()).toBeNull();
      expect(service.loading()).toBe(false);
      expect(service.error()).toBeNull();
      expect(service.currentPage()).toBe(1);
      expect(service.pageSize()).toBe(10);
    }));
  });

  describe('Error Handling', () => {
    it('should preserve existing stacks on error', fakeAsync(() => {
      // Wait for initial successful load
      tick(300);
      expect(service.stacks().length).toBe(1);

      // Cause an error on next load
      apiService.getStacks.and.returnValue(throwError(() => ({ message: 'Network error' })));
      service.load();
      tick(300);

      // Stacks should still be there, just error is set
      expect(service.stacks().length).toBe(1);
      expect(service.error()).toBe('Network error');
    }));

    it('should handle default error messages', async () => {
      apiService.createStack.and.returnValue(throwError(() => ({})));

      const request: CreateStackRequest = {
        name: 'Test',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      await service.createStack(request);
      expect(service.error()).toBe('Failed to create stack');
    });
  });

  describe('Reactive Updates', () => {
    it('should react to multiple parameter changes', fakeAsync(() => {
      apiService.getStacks.calls.reset();

      service.setSearch('test');
      tick(300);
      expect(apiService.getStacks).toHaveBeenCalledTimes(1);

      service.setPage(2);
      tick(300);
      expect(apiService.getStacks).toHaveBeenCalledTimes(2);

      service.setSorting('name', 'asc');
      tick(300);
      expect(apiService.getStacks).toHaveBeenCalledTimes(3);
    }));

    it('should not trigger duplicate API calls for same params', fakeAsync(() => {
      apiService.getStacks.calls.reset();

      service.setPage(2);
      tick(300);
      expect(apiService.getStacks).toHaveBeenCalledTimes(1);

      service.setPage(2); // Same page
      tick(300);
      expect(apiService.getStacks).toHaveBeenCalledTimes(1); // No additional call
    }));
  });
});
