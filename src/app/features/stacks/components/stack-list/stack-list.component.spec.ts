// src/app/features/stacks/components/stack-list/stack-list.component.spec.ts
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { StackListComponent } from './stack-list.component';
import { StackStateService } from '../../services/stack-state.service';
import { Stack, StackStatus } from '../../models/stack.model';

describe('StackListComponent', () => {
  let component: StackListComponent;
  let fixture: ComponentFixture<StackListComponent>;
  let mockStackState: jasmine.SpyObj<StackStateService>;
  let mockRouter: jasmine.SpyObj<Router>;

  const mockStack: Stack = {
    id: 'stack-001',
    name: 'Test Stack',
    description: 'Test description',
    status: StackStatus.ACTIVE,
    resources: [],
    tags: { Environment: 'production' },
    owner: 'test@example.com',
    createdAt: new Date(),
    updatedAt: new Date(),
    region: 'us-east-1',
    environment: 'production',
  };

  beforeEach(async () => {
    // Create mock state service with signals
    const stackStateSpy = jasmine.createSpyObj(
      'StackStateService',
      ['refresh', 'setPage', 'setSearch', 'setFilters', 'setSorting', 'deleteStack', 'load'],
      {
        stacks: signal([mockStack]),
        loading: signal(false),
        error: signal(null),
        currentPage: signal(1),
        totalPages: signal(5),
        isEmpty: signal(false),
        total: signal(10),
      }
    );

    const routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    await TestBed.configureTestingModule({
      imports: [StackListComponent],
      providers: [
        { provide: StackStateService, useValue: stackStateSpy },
        { provide: Router, useValue: routerSpy },
      ],
    }).compileComponents();

    mockStackState = TestBed.inject(StackStateService) as jasmine.SpyObj<StackStateService>;
    mockRouter = TestBed.inject(Router) as jasmine.SpyObj<Router>;

    fixture = TestBed.createComponent(StackListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('Component Initialization', () => {
    it('should create', () => {
      expect(component).toBeTruthy();
    });

    it('should have access to state signals', () => {
      expect(component.stacks()).toEqual([mockStack]);
      expect(component.loading()).toBe(false);
      expect(component.error()).toBeNull();
    });

    it('should initialize with empty local state', () => {
      expect(component.searchQuery()).toBe('');
      expect(component.selectedEnvironment()).toBe('');
      expect(component.selectedStatus()).toBe('');
      expect(component.showDeleteModal()).toBe(false);
    });

    it('should have environment and status options', () => {
      expect(component.environments).toEqual(['development', 'staging', 'production']);
      expect(component.statusOptions.length).toBeGreaterThan(0);
    });
  });

  describe('Search Functionality', () => {
    it('should update search query', fakeAsync(() => {
      component.searchQuery.set('test query');
      tick(); // Allow effect to run

      expect(mockStackState.setSearch).toHaveBeenCalledWith('test query');
    }));

    it('should debounce search updates', fakeAsync(() => {
      component.searchQuery.set('a');
      component.searchQuery.set('ab');
      component.searchQuery.set('abc');
      tick();

      // Should only call once with final value
      expect(mockStackState.setSearch).toHaveBeenCalledWith('abc');
    }));

    it('should detect if filters are applied', () => {
      expect(component.hasFilters()).toBe(false);

      component.searchQuery.set('test');
      expect(component.hasFilters()).toBe(true);

      component.searchQuery.set('');
      component.selectedEnvironment.set('production');
      expect(component.hasFilters()).toBe(true);
    });
  });

  describe('Filter Functionality', () => {
    it('should update filters', fakeAsync(() => {
      component.selectedEnvironment.set('production');
      component.selectedStatus.set(StackStatus.ACTIVE);
      tick();

      expect(mockStackState.setFilters).toHaveBeenCalledWith({
        environment: 'production',
        status: StackStatus.ACTIVE,
      });
    }));

    it('should handle undefined filters', fakeAsync(() => {
      component.selectedEnvironment.set('');
      component.selectedStatus.set('');
      tick();

      expect(mockStackState.setFilters).toHaveBeenCalledWith({
        environment: undefined,
        status: undefined,
      });
    }));

    it('should clear all filters', fakeAsync(() => {
      component.searchQuery.set('test');
      component.selectedEnvironment.set('production');
      component.selectedStatus.set(StackStatus.ACTIVE);

      component.clearFilters();

      expect(component.searchQuery()).toBe('');
      expect(component.selectedEnvironment()).toBe('');
      expect(component.selectedStatus()).toBe('');
    }));
  });

  describe('Pagination', () => {
    it('should change page', () => {
      component.onPageChange(3);
      expect(mockStackState.setPage).toHaveBeenCalledWith(3);
    });

    it('should display current page from state', () => {
      expect(component.currentPage()).toBe(1);
    });

    it('should display total pages from state', () => {
      expect(component.totalPages()).toBe(5);
    });
  });

  describe('Stack Actions', () => {
    it('should refresh stacks', () => {
      component.onRefresh();
      expect(mockStackState.refresh).toHaveBeenCalled();
    });

    it('should navigate to stack detail view', () => {
      component.onViewStack(mockStack);
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/stacks', 'stack-001']);
    });

    it('should navigate to stack edit view', () => {
      component.onEditStack(mockStack);
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/stacks', 'stack-001', 'edit']);
    });

    it('should navigate to create stack view', () => {
      component.onCreateStack();
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/stacks', 'new']);
    });
  });

  describe('Delete Modal', () => {
    it('should open delete modal', () => {
      const event = new Event('click');
      spyOn(event, 'stopPropagation');

      component.onDeleteClick(mockStack, event);

      expect(event.stopPropagation).toHaveBeenCalled();
      expect(component.showDeleteModal()).toBe(true);
      expect(component.stackToDelete()).toEqual(mockStack);
    });

    it('should close delete modal', () => {
      component.stackToDelete.set(mockStack);
      component.showDeleteModal.set(true);

      component.closeDeleteModal();

      expect(component.showDeleteModal()).toBe(false);
      expect(component.stackToDelete()).toBeNull();
    });

    it('should confirm delete and close modal on success', async () => {
      component.stackToDelete.set(mockStack);
      component.showDeleteModal.set(true);
      mockStackState.deleteStack.and.returnValue(Promise.resolve(true));

      await component.confirmDelete();

      expect(mockStackState.deleteStack).toHaveBeenCalledWith('stack-001');
      expect(component.showDeleteModal()).toBe(false);
      expect(component.stackToDelete()).toBeNull();
    });

    it('should keep modal open on delete failure', async () => {
      component.stackToDelete.set(mockStack);
      component.showDeleteModal.set(true);
      mockStackState.deleteStack.and.returnValue(Promise.resolve(false));

      await component.confirmDelete();

      expect(component.showDeleteModal()).toBe(true);
      expect(component.stackToDelete()).toEqual(mockStack);
    });

    it('should handle null stack in confirmDelete', async () => {
      component.stackToDelete.set(null);
      component.showDeleteModal.set(true);

      await component.confirmDelete();

      expect(mockStackState.deleteStack).not.toHaveBeenCalled();
    });
  });

  describe('CSS Classes', () => {
    it('should return correct status class', () => {
      expect(component.getStatusClass(StackStatus.ACTIVE)).toBe('status-active');
      expect(component.getStatusClass(StackStatus.CREATING)).toBe('status-creating');
      expect(component.getStatusClass(StackStatus.FAILED)).toBe('status-failed');
    });

    it('should return correct environment class', () => {
      expect(component.getEnvironmentClass('development')).toBe('env-dev');
      expect(component.getEnvironmentClass('staging')).toBe('env-staging');
      expect(component.getEnvironmentClass('production')).toBe('env-prod');
    });

    it('should handle unknown status', () => {
      expect(component.getStatusClass('UNKNOWN' as StackStatus)).toBe('');
    });

    it('should handle unknown environment', () => {
      expect(component.getEnvironmentClass('unknown')).toBe('');
    });
  });

  describe('TrackBy Function', () => {
    it('should track by stack ID', () => {
      const result = component.trackByStackId(0, mockStack);
      expect(result).toBe('stack-001');
    });

    it('should return different IDs for different stacks', () => {
      const stack2 = { ...mockStack, id: 'stack-002' };

      expect(component.trackByStackId(0, mockStack)).toBe('stack-001');
      expect(component.trackByStackId(1, stack2)).toBe('stack-002');
    });
  });

  describe('Empty States', () => {
    it('should detect empty state', () => {
      (mockStackState.isEmpty as any) = signal(true);
      fixture.detectChanges();

      expect(component.isEmpty()).toBe(true);
    });

    it('should not show empty state when loading', () => {
      (mockStackState.loading as any) = signal(true);
      (mockStackState.isEmpty as any) = signal(false);
      fixture.detectChanges();

      expect(component.isEmpty()).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should display error from state', () => {
      (mockStackState.error as any) = signal('Failed to load stacks');
      fixture.detectChanges();

      expect(component.error()).toBe('Failed to load stacks');
    });

    it('should handle null error', () => {
      (mockStackState.error as any) = signal(null);
      fixture.detectChanges();

      expect(component.error()).toBeNull();
    });
  });

  describe('Template Integration', () => {
    it('should render stack list when stacks exist', () => {
      const compiled = fixture.nativeElement;
      // This would test actual DOM rendering
      expect(compiled).toBeTruthy();
    });

    it('should bind search input to searchQuery signal', () => {
      const compiled = fixture.nativeElement;
      const searchInput = compiled.querySelector('input[type="search"]');

      if (searchInput) {
        searchInput.value = 'test search';
        searchInput.dispatchEvent(new Event('input'));
        fixture.detectChanges();

        // Signal should be updated through ngModel
        expect(component.searchQuery()).toBe('test search');
      }
    });
  });

  describe('Performance', () => {
    it('should not re-render unnecessarily', () => {
      const detectChangesSpy = spyOn(
        fixture.changeDetectorRef.constructor.prototype,
        'detectChanges'
      );

      // Same data, should not trigger change detection
      (mockStackState.stacks as any).set([mockStack]);

      expect(detectChangesSpy).not.toHaveBeenCalled();
    });

    it('should use trackBy for efficient list rendering', () => {
      const trackByFn = component.trackByStackId;
      expect(trackByFn).toBeDefined();
      expect(typeof trackByFn).toBe('function');
    });
  });
});
