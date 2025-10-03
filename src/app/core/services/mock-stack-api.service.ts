// src/app/core/services/mock-stack-api.service.ts
import { Injectable, signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay, map } from 'rxjs/operators';
import {
  Stack,
  StackStatus,
  CreateStackRequest,
  UpdateStackRequest,
  PatchStackRequest,
  StackListResponse,
  StackQueryParams,
  Resource,
  ResourceType,
} from '../../features/stacks/models/stack.model';

@Injectable({
  providedIn: 'root',
})
export class MockStackApiService {
  private stacks = signal<Stack[]>(this.generateMockStacks());
  private mockDelay = 500; // Simulate network delay

  private generateMockStacks(): Stack[] {
    return [
      {
        id: 'stack-001',
        name: 'Production Web Stack',
        description: 'Main production infrastructure for web application',
        status: StackStatus.ACTIVE,
        resources: [
          {
            id: 'res-001',
            type: ResourceType.EC2,
            name: 'web-server-prod',
            configuration: {
              instanceType: 't3.large',
              ami: 'ami-12345678',
              securityGroups: ['sg-web-prod'],
              publicIp: true,
            },
            status: 'running',
            createdAt: new Date('2024-01-15'),
            updatedAt: new Date('2024-01-15'),
          },
          {
            id: 'res-002',
            type: ResourceType.S3,
            name: 'assets-bucket-prod',
            configuration: {
              bucketName: 'my-app-assets-prod',
              region: 'us-east-1',
              versioning: true,
              encryption: true,
              publicAccess: false,
            },
            status: 'available',
            createdAt: new Date('2024-01-15'),
            updatedAt: new Date('2024-01-15'),
          },
        ],
        tags: { Environment: 'production', Team: 'platform' },
        owner: 'john.doe@example.com',
        createdAt: new Date('2024-01-15'),
        updatedAt: new Date('2024-01-20'),
        region: 'us-east-1',
        environment: 'production',
      },
      {
        id: 'stack-002',
        name: 'Development Stack',
        description: 'Development environment for testing',
        status: StackStatus.ACTIVE,
        resources: [
          {
            id: 'res-003',
            type: ResourceType.EC2,
            name: 'web-server-dev',
            configuration: {
              instanceType: 't3.small',
              ami: 'ami-87654321',
              securityGroups: ['sg-web-dev'],
              publicIp: true,
            },
            status: 'running',
            createdAt: new Date('2024-02-01'),
            updatedAt: new Date('2024-02-01'),
          },
        ],
        tags: { Environment: 'development', Team: 'engineering' },
        owner: 'jane.smith@example.com',
        createdAt: new Date('2024-02-01'),
        updatedAt: new Date('2024-02-05'),
        region: 'us-west-2',
        environment: 'development',
      },
      {
        id: 'stack-003',
        name: 'Staging Database Stack',
        description: 'Staging database infrastructure',
        status: StackStatus.UPDATING,
        resources: [
          {
            id: 'res-004',
            type: ResourceType.RDS,
            name: 'db-staging',
            configuration: {
              instanceClass: 'db.t3.medium',
              engine: 'postgres',
              version: '14.5',
            },
            status: 'updating',
            createdAt: new Date('2024-01-20'),
            updatedAt: new Date('2024-02-10'),
          },
        ],
        tags: { Environment: 'staging', Team: 'data' },
        owner: 'admin@example.com',
        createdAt: new Date('2024-01-20'),
        updatedAt: new Date('2024-02-10'),
        region: 'eu-west-1',
        environment: 'staging',
      },
    ];
  }

  getStacks(params?: StackQueryParams): Observable<StackListResponse> {
    return of(null).pipe(
      delay(this.mockDelay),
      map(() => {
        let filteredStacks = [...this.stacks()];

        // Apply filters
        if (params?.status) {
          filteredStacks = filteredStacks.filter((s) => s.status === params.status);
        }
        if (params?.environment) {
          filteredStacks = filteredStacks.filter((s) => s.environment === params.environment);
        }
        if (params?.search) {
          const search = params.search.toLowerCase();
          filteredStacks = filteredStacks.filter(
            (s) =>
              s.name.toLowerCase().includes(search) || s.description.toLowerCase().includes(search)
          );
        }

        // Apply sorting
        if (params?.sortBy) {
          filteredStacks.sort((a, b) => {
            const aVal = a[params.sortBy!];
            const bVal = b[params.sortBy!];
            const comparison = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
            return params.sortOrder === 'desc' ? -comparison : comparison;
          });
        }

        // Apply pagination
        const page = params?.page || 1;
        const pageSize = params?.pageSize || 10;
        const start = (page - 1) * pageSize;
        const paginatedStacks = filteredStacks.slice(start, start + pageSize);

        return {
          stacks: paginatedStacks,
          total: filteredStacks.length,
          page,
          pageSize,
        };
      })
    );
  }

  getStack(id: string): Observable<Stack> {
    return of(null).pipe(
      delay(this.mockDelay),
      map(() => {
        const stack = this.stacks().find((s) => s.id === id);
        if (!stack) {
          throw new Error(`Stack with id ${id} not found`);
        }
        return stack;
      })
    );
  }

  createStack(request: CreateStackRequest): Observable<Stack> {
    return of(null).pipe(
      delay(this.mockDelay),
      map(() => {
        const newStack: Stack = {
          id: `stack-${Date.now()}`,
          name: request.name,
          description: request.description,
          status: StackStatus.CREATING,
          resources: request.resources.map((r, idx) => ({
            ...r,
            id: `res-${Date.now()}-${idx}`,
            status: 'creating',
            createdAt: new Date(),
            updatedAt: new Date(),
          })),
          tags: request.tags || {},
          owner: 'current.user@example.com',
          createdAt: new Date(),
          updatedAt: new Date(),
          region: request.region,
          environment: request.environment,
        };

        this.stacks.update((stacks) => [...stacks, newStack]);

        // Simulate status change to ACTIVE after creation
        setTimeout(() => {
          this.stacks.update((stacks) =>
            stacks.map((s) => (s.id === newStack.id ? { ...s, status: StackStatus.ACTIVE } : s))
          );
        }, 2000);

        return newStack;
      })
    );
  }

  updateStack(id: string, request: UpdateStackRequest): Observable<Stack> {
    return of(null).pipe(
      delay(this.mockDelay),
      map(() => {
        const stackIndex = this.stacks().findIndex((s) => s.id === id);
        if (stackIndex === -1) {
          throw new Error(`Stack with id ${id} not found`);
        }

        const updatedStack: Stack = {
          ...this.stacks()[stackIndex],
          ...request,
          updatedAt: new Date(),
          status: StackStatus.UPDATING,
        };

        this.stacks.update((stacks) => [
          ...stacks.slice(0, stackIndex),
          updatedStack,
          ...stacks.slice(stackIndex + 1),
        ]);

        // Simulate status change back to ACTIVE
        setTimeout(() => {
          this.stacks.update((stacks) =>
            stacks.map((s) => (s.id === id ? { ...s, status: StackStatus.ACTIVE } : s))
          );
        }, 2000);

        return updatedStack;
      })
    );
  }

  patchStack(id: string, request: PatchStackRequest): Observable<Stack> {
    return of(null).pipe(
      delay(this.mockDelay),
      map(() => {
        const stackIndex = this.stacks().findIndex((s) => s.id === id);
        if (stackIndex === -1) {
          throw new Error(`Stack with id ${id} not found`);
        }

        const patchedStack: Stack = {
          ...this.stacks()[stackIndex],
          ...request,
          tags: request.tags
            ? { ...this.stacks()[stackIndex].tags, ...request.tags }
            : this.stacks()[stackIndex].tags,
          updatedAt: new Date(),
        };

        this.stacks.update((stacks) => [
          ...stacks.slice(0, stackIndex),
          patchedStack,
          ...stacks.slice(stackIndex + 1),
        ]);

        return patchedStack;
      })
    );
  }

  deleteStack(id: string): Observable<void> {
    return of(null).pipe(
      delay(this.mockDelay),
      map(() => {
        const stackExists = this.stacks().some((s) => s.id === id);
        if (!stackExists) {
          throw new Error(`Stack with id ${id} not found`);
        }

        // First update status to DELETING
        this.stacks.update((stacks) =>
          stacks.map((s) => (s.id === id ? { ...s, status: StackStatus.DELETING } : s))
        );

        // Then remove after delay
        setTimeout(() => {
          this.stacks.update((stacks) => stacks.filter((s) => s.id !== id));
        }, 1500);
      })
    );
  }

  // Utility method for testing
  reset(): void {
    this.stacks.set(this.generateMockStacks());
  }

  // Utility method to simulate errors for testing
  simulateError(errorType: 'network' | 'server' | 'notfound'): Observable<never> {
    const errors = {
      network: { status: 0, message: 'Network error' },
      server: { status: 500, message: 'Internal server error' },
      notfound: { status: 404, message: 'Resource not found' },
    };
    return throwError(() => errors[errorType]).pipe(delay(this.mockDelay));
  }
}
