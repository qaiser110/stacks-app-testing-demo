// src/app/core/services/mock-stack-api.service.spec.ts
import { TestBed, fakeAsync, tick, flush } from '@angular/core/testing';
import { MockStackApiService } from './mock-stack-api.service';
import {
  StackStatus,
  ResourceType,
  CreateStackRequest,
} from '../../features/stacks/models/stack.model';

describe('MockStackApiService', () => {
  let service: MockStackApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MockStackApiService);
  });

  afterEach(() => {
    service.reset();
  });

  describe('getStacks', () => {
    it('should return list of stacks', fakeAsync(() => {
      let result: any;
      service.getStacks().subscribe((response) => {
        result = response;
      });

      tick(500); // Wait for mock delay

      expect(result).toBeDefined();
      expect(result.stacks).toBeInstanceOf(Array);
      expect(result.stacks.length).toBeGreaterThan(0);
      expect(result.total).toBeGreaterThan(0);
    }));

    it('should apply status filter', fakeAsync(() => {
      let result: any;
      service.getStacks({ status: StackStatus.ACTIVE }).subscribe((response) => {
        result = response;
      });

      tick(500);

      expect(result.stacks.every((s: any) => s.status === StackStatus.ACTIVE)).toBe(true);
    }));

    it('should apply environment filter', fakeAsync(() => {
      let result: any;
      service.getStacks({ environment: 'production' }).subscribe((response) => {
        result = response;
      });

      tick(500);

      expect(result.stacks.every((s: any) => s.environment === 'production')).toBe(true);
    }));

    it('should apply search filter', fakeAsync(() => {
      let result: any;
      service.getStacks({ search: 'Production' }).subscribe((response) => {
        result = response;
      });

      tick(500);

      expect(result.stacks.length).toBeGreaterThan(0);
      expect(result.stacks[0].name).toContain('Production');
    }));

    it('should apply pagination', fakeAsync(() => {
      let result: any;
      service.getStacks({ page: 1, pageSize: 2 }).subscribe((response) => {
        result = response;
      });

      tick(500);

      expect(result.stacks.length).toBeLessThanOrEqual(2);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(2);
    }));

    it('should sort by name ascending', fakeAsync(() => {
      let result: any;
      service.getStacks({ sortBy: 'name', sortOrder: 'asc' }).subscribe((response) => {
        result = response;
      });

      tick(500);

      const names = result.stacks.map((s: any) => s.name);
      const sortedNames = [...names].sort();
      expect(names).toEqual(sortedNames);
    }));

    it('should sort by createdAt descending', fakeAsync(() => {
      let result: any;
      service.getStacks({ sortBy: 'createdAt', sortOrder: 'desc' }).subscribe((response) => {
        result = response;
      });

      tick(500);

      const dates = result.stacks.map((s: any) => s.createdAt.getTime());
      for (let i = 1; i < dates.length; i++) {
        expect(dates[i - 1]).toBeGreaterThanOrEqual(dates[i]);
      }
    }));

    it('should combine multiple filters', fakeAsync(() => {
      let result: any;
      service
        .getStacks({
          status: StackStatus.ACTIVE,
          environment: 'production',
          pageSize: 5,
        })
        .subscribe((response) => {
          result = response;
        });

      tick(500);

      expect(
        result.stacks.every(
          (s: any) => s.status === StackStatus.ACTIVE && s.environment === 'production'
        )
      ).toBe(true);
      expect(result.stacks.length).toBeLessThanOrEqual(5);
    }));
  });

  describe('getStack', () => {
    it('should return stack by id', fakeAsync(() => {
      let result: any;
      service.getStack('stack-001').subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result).toBeDefined();
      expect(result.id).toBe('stack-001');
      expect(result.name).toBeDefined();
    }));

    it('should throw error for non-existent stack', fakeAsync(() => {
      let error: any;
      service.getStack('non-existent').subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
      expect(error.message).toContain('not found');
    }));

    it('should return stack with resources', fakeAsync(() => {
      let result: any;
      service.getStack('stack-001').subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result.resources).toBeInstanceOf(Array);
      expect(result.resources.length).toBeGreaterThan(0);
      expect(result.resources[0].id).toBeDefined();
      expect(result.resources[0].type).toBeDefined();
    }));
  });

  describe('createStack', () => {
    it('should create new stack', fakeAsync(() => {
      const request: CreateStackRequest = {
        name: 'Test Stack',
        description: 'Test description',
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

      let result: any;
      service.createStack(request).subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe('Test Stack');
      expect(result.status).toBe(StackStatus.CREATING);
      expect(result.resources.length).toBe(1);
      expect(result.resources[0].id).toBeDefined();

      // Verify stack status changes to ACTIVE
      tick(2000);

      let updatedStack: any;
      service.getStack(result.id).subscribe((stack) => {
        updatedStack = stack;
      });
      tick(500);

      expect(updatedStack.status).toBe(StackStatus.ACTIVE);
      flush();
    }));

    it('should assign unique IDs to created stacks', fakeAsync(() => {
      const request: CreateStackRequest = {
        name: 'Stack 1',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      let stack1: any, stack2: any;
      service.createStack(request).subscribe((s) => {
        stack1 = s;
      });
      tick(500);

      service.createStack({ ...request, name: 'Stack 2' }).subscribe((s) => {
        stack2 = s;
      });
      tick(500);

      expect(stack1.id).not.toBe(stack2.id);
      flush();
    }));

    it('should set default tags and owner', fakeAsync(() => {
      const request: CreateStackRequest = {
        name: 'Test Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };

      let result: any;
      service.createStack(request).subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result.tags).toEqual({});
      expect(result.owner).toBe('current.user@example.com');
      flush();
    }));

    it('should preserve custom tags', fakeAsync(() => {
      const request: CreateStackRequest = {
        name: 'Test Stack',
        description: 'Test',
        resources: [],
        tags: { custom: 'value', team: 'engineering' },
        region: 'us-east-1',
        environment: 'development',
      };

      let result: any;
      service.createStack(request).subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result.tags).toEqual({ custom: 'value', team: 'engineering' });
      flush();
    }));
  });

  describe('updateStack', () => {
    it('should update existing stack', fakeAsync(() => {
      const updateRequest = {
        name: 'Updated Stack Name',
        description: 'Updated description',
      };

      let result: any;
      service.updateStack('stack-001', updateRequest).subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result.name).toBe('Updated Stack Name');
      expect(result.description).toBe('Updated description');
      expect(result.status).toBe(StackStatus.UPDATING);

      // Verify status changes back to ACTIVE
      tick(2000);

      let updatedStack: any;
      service.getStack('stack-001').subscribe((stack) => {
        updatedStack = stack;
      });
      tick(500);

      expect(updatedStack.status).toBe(StackStatus.ACTIVE);
      flush();
    }));

    it('should throw error for non-existent stack', fakeAsync(() => {
      let error: any;
      service.updateStack('non-existent', { name: 'Test' }).subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
      expect(error.message).toContain('not found');
    }));

    it('should update updatedAt timestamp', fakeAsync(() => {
      let originalStack: any;
      service.getStack('stack-001').subscribe((s) => {
        originalStack = s;
      });
      tick(500);

      const originalTimestamp = originalStack.updatedAt.getTime();

      tick(100); // Ensure time difference

      let updatedStack: any;
      service.updateStack('stack-001', { name: 'New Name' }).subscribe((s) => {
        updatedStack = s;
      });
      tick(500);

      expect(updatedStack.updatedAt.getTime()).toBeGreaterThan(originalTimestamp);
      flush();
    }));
  });

  describe('patchStack', () => {
    it('should patch stack status', fakeAsync(() => {
      let result: any;
      service.patchStack('stack-001', { status: StackStatus.ACTIVE }).subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result.status).toBe(StackStatus.ACTIVE);
    }));

    it('should merge tags', fakeAsync(() => {
      let result: any;
      service.patchStack('stack-001', { tags: { newTag: 'value' } }).subscribe((stack) => {
        result = stack;
      });

      tick(500);

      expect(result.tags.newTag).toBe('value');
      expect(result.tags.Environment).toBe('production'); // Original tag preserved
    }));

    it('should throw error for non-existent stack', fakeAsync(() => {
      let error: any;
      service.patchStack('non-existent', { tags: {} }).subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
    }));
  });

  describe('deleteStack', () => {
    it('should delete stack', fakeAsync(() => {
      let deleteComplete = false;
      service.deleteStack('stack-001').subscribe(() => {
        deleteComplete = true;
      });

      tick(500);
      expect(deleteComplete).toBe(true);

      // Verify stack status changes to DELETING, then removed
      tick(1500);

      let error: any;
      service.getStack('stack-001').subscribe({
        next: () => fail('Stack should be deleted'),
        error: (e) => {
          error = e;
        },
      });
      tick(500);

      expect(error).toBeDefined();
    }));

    it('should throw error for non-existent stack', fakeAsync(() => {
      let error: any;
      service.deleteStack('non-existent').subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
      expect(error.message).toContain('not found');
    }));

    it('should remove stack from list after deletion', fakeAsync(() => {
      let initialCount: number;
      service.getStacks().subscribe((response) => {
        initialCount = response.total;
      });
      tick(500);

      service.deleteStack('stack-001').subscribe();
      tick(2000); // Wait for deletion to complete

      let finalCount: number;
      service.getStacks().subscribe((response) => {
        finalCount = response.total;
      });
      tick(500);

      expect(finalCount).toBe(initialCount - 1);
    }));
  });

  describe('Error Simulation', () => {
    it('should simulate network error', fakeAsync(() => {
      let error: any;
      service.simulateError('network').subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
      expect(error.status).toBe(0);
      expect(error.message).toBe('Network error');
    }));

    it('should simulate server error', fakeAsync(() => {
      let error: any;
      service.simulateError('server').subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
      expect(error.status).toBe(500);
    }));

    it('should simulate not found error', fakeAsync(() => {
      let error: any;
      service.simulateError('notfound').subscribe({
        next: () => fail('Should have thrown error'),
        error: (e) => {
          error = e;
        },
      });

      tick(500);

      expect(error).toBeDefined();
      expect(error.status).toBe(404);
    }));
  });

  describe('Reset', () => {
    it('should reset to initial state', fakeAsync(() => {
      // Create a new stack
      const request: CreateStackRequest = {
        name: 'New Stack',
        description: 'Test',
        resources: [],
        region: 'us-east-1',
        environment: 'development',
      };
      service.createStack(request).subscribe();
      tick(500);

      let beforeReset: number;
      service.getStacks().subscribe((response) => {
        beforeReset = response.total;
      });
      tick(500);

      // Reset
      service.reset();

      let afterReset: number;
      service.getStacks().subscribe((response) => {
        afterReset = response.total;
      });
      tick(500);

      expect(afterReset).toBe(3); // Initial mock data count
      expect(afterReset).toBeLessThan(beforeReset);
    }));
  });
});
