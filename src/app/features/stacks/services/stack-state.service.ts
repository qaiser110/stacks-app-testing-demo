// src/app/features/stacks/services/stack-state.service.ts
import { Injectable, inject, signal, computed, effect } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Subject, merge, EMPTY } from 'rxjs';
import { switchMap, tap, catchError, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { StackApiService } from '../../../core/services/stack-api.service';
import {
  Stack,
  StackQueryParams,
  CreateStackRequest,
  UpdateStackRequest,
  PatchStackRequest,
} from '../models/stack.model';

interface StackState {
  stacks: Stack[];
  selectedStack: Stack | null;
  loading: boolean;
  error: string | null;
  total: number;
  currentPage: number;
  pageSize: number;
}

@Injectable({
  providedIn: 'root',
})
export class StackStateService {
  private readonly api = inject(StackApiService);

  // Internal state signals
  private readonly state = signal<StackState>({
    stacks: [],
    selectedStack: null,
    loading: false,
    error: null,
    total: 0,
    currentPage: 1,
    pageSize: 10,
  });

  // Query parameters signal
  private readonly queryParams = signal<StackQueryParams>({
    page: 1,
    pageSize: 10,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  });

  // Triggers for actions
  private readonly loadTrigger$ = new Subject<void>();
  private readonly refreshTrigger$ = new Subject<void>();

  // Public read-only computed signals
  readonly stacks = computed(() => this.state().stacks);
  readonly selectedStack = computed(() => this.state().selectedStack);
  readonly loading = computed(() => this.state().loading);
  readonly error = computed(() => this.state().error);
  readonly total = computed(() => this.state().total);
  readonly currentPage = computed(() => this.state().currentPage);
  readonly pageSize = computed(() => this.state().pageSize);

  // Computed derived values
  readonly hasStacks = computed(() => this.state().stacks.length > 0);
  readonly totalPages = computed(() => Math.ceil(this.state().total / this.state().pageSize));
  readonly isEmpty = computed(() => !this.state().loading && this.state().stacks.length === 0);

  constructor() {
    // Set up reactive data loading
    const queryParams$ = toObservable(this.queryParams).pipe(
      debounceTime(300),
      distinctUntilChanged((prev, curr) => JSON.stringify(prev) === JSON.stringify(curr))
    );

    const load$ = merge(queryParams$, this.loadTrigger$, this.refreshTrigger$).pipe(
      tap(() => this.setLoading(true)),
      switchMap(() =>
        this.api.getStacks(this.queryParams()).pipe(
          tap((response) => {
            this.state.update((s) => ({
              ...s,
              stacks: response.stacks,
              total: response.total,
              currentPage: response.page,
              pageSize: response.pageSize,
              loading: false,
              error: null,
            }));
          }),
          catchError((error) => {
            this.state.update((s) => ({
              ...s,
              loading: false,
              error: error.message || 'Failed to load stacks',
            }));
            return EMPTY;
          })
        )
      )
    );

    // Subscribe to the data loading stream
    toSignal(load$, { initialValue: null });

    // Auto-load on initialization
    effect(
      () => {
        this.loadTrigger$.next();
      },
      { allowSignalWrites: true }
    );
  }

  /**
   * Load stacks with current query parameters
   */
  load(): void {
    this.loadTrigger$.next();
  }

  /**
   * Refresh stacks (bypasses debounce)
   */
  refresh(): void {
    this.refreshTrigger$.next();
  }

  /**
   * Update query parameters
   */
  updateQueryParams(params: Partial<StackQueryParams>): void {
    this.queryParams.update((current) => ({
      ...current,
      ...params,
    }));
  }

  /**
   * Set search query
   */
  setSearch(search: string): void {
    this.updateQueryParams({ search, page: 1 });
  }

  /**
   * Set page
   */
  setPage(page: number): void {
    this.updateQueryParams({ page });
  }

  /**
   * Set page size
   */
  setPageSize(pageSize: number): void {
    this.updateQueryParams({ pageSize, page: 1 });
  }

  /**
   * Set sorting
   */
  setSorting(sortBy: StackQueryParams['sortBy'], sortOrder: StackQueryParams['sortOrder']): void {
    this.updateQueryParams({ sortBy, sortOrder });
  }

  /**
   * Set filters
   */
  setFilters(filters: Pick<StackQueryParams, 'status' | 'environment'>): void {
    this.updateQueryParams({ ...filters, page: 1 });
  }

  /**
   * Load a specific stack by ID
   */
  async loadStack(id: string): Promise<void> {
    this.setLoading(true);
    try {
      const stack = await this.api.getStack(id).toPromise();
      this.state.update((s) => ({
        ...s,
        selectedStack: stack || null,
        loading: false,
        error: null,
      }));
    } catch (error: any) {
      this.state.update((s) => ({
        ...s,
        loading: false,
        error: error.message || 'Failed to load stack',
      }));
    }
  }

  /**
   * Create a new stack
   */
  async createStack(request: CreateStackRequest): Promise<Stack | null> {
    this.setLoading(true);
    try {
      const stack = await this.api.createStack(request).toPromise();
      if (stack) {
        this.state.update((s) => ({
          ...s,
          stacks: [stack, ...s.stacks],
          total: s.total + 1,
          loading: false,
          error: null,
        }));
        return stack;
      }
      return null;
    } catch (error: any) {
      this.state.update((s) => ({
        ...s,
        loading: false,
        error: error.message || 'Failed to create stack',
      }));
      return null;
    }
  }

  /**
   * Update a stack
   */
  async updateStack(id: string, request: UpdateStackRequest): Promise<Stack | null> {
    this.setLoading(true);
    try {
      const stack = await this.api.updateStack(id, request).toPromise();
      if (stack) {
        this.state.update((s) => ({
          ...s,
          stacks: s.stacks.map((st) => (st.id === id ? stack : st)),
          selectedStack: s.selectedStack?.id === id ? stack : s.selectedStack,
          loading: false,
          error: null,
        }));
        return stack;
      }
      return null;
    } catch (error: any) {
      this.state.update((s) => ({
        ...s,
        loading: false,
        error: error.message || 'Failed to update stack',
      }));
      return null;
    }
  }

  /**
   * Patch a stack
   */
  async patchStack(id: string, request: PatchStackRequest): Promise<Stack | null> {
    try {
      const stack = await this.api.patchStack(id, request).toPromise();
      if (stack) {
        this.state.update((s) => ({
          ...s,
          stacks: s.stacks.map((st) => (st.id === id ? stack : st)),
          selectedStack: s.selectedStack?.id === id ? stack : s.selectedStack,
          error: null,
        }));
        return stack;
      }
      return null;
    } catch (error: any) {
      this.state.update((s) => ({
        ...s,
        error: error.message || 'Failed to patch stack',
      }));
      return null;
    }
  }

  /**
   * Delete a stack
   */
  async deleteStack(id: string): Promise<boolean> {
    this.setLoading(true);
    try {
      await this.api.deleteStack(id).toPromise();
      this.state.update((s) => ({
        ...s,
        stacks: s.stacks.filter((st) => st.id !== id),
        selectedStack: s.selectedStack?.id === id ? null : s.selectedStack,
        total: s.total - 1,
        loading: false,
        error: null,
      }));
      return true;
    } catch (error: any) {
      this.state.update((s) => ({
        ...s,
        loading: false,
        error: error.message || 'Failed to delete stack',
      }));
      return false;
    }
  }

  /**
   * Clear selected stack
   */
  clearSelectedStack(): void {
    this.state.update((s) => ({
      ...s,
      selectedStack: null,
    }));
  }

  /**
   * Clear error
   */
  clearError(): void {
    this.state.update((s) => ({
      ...s,
      error: null,
    }));
  }

  /**
   * Reset state
   */
  reset(): void {
    this.state.set({
      stacks: [],
      selectedStack: null,
      loading: false,
      error: null,
      total: 0,
      currentPage: 1,
      pageSize: 10,
    });
    this.queryParams.set({
      page: 1,
      pageSize: 10,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
  }

  private setLoading(loading: boolean): void {
    this.state.update((s) => ({ ...s, loading }));
  }
}
