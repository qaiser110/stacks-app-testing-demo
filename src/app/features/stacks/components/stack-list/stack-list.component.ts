// src/app/features/stacks/components/stack-list/stack-list.component.ts
import { Component, inject, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { StackStateService } from '../../services/stack-state.service';
import { Stack, StackStatus } from '../../models/stack.model';

@Component({
  selector: 'app-stack-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './stack-list.component.html',
  styleUrls: ['./stack-list.component.scss'],
})
export class StackListComponent {
  private readonly stackState = inject(StackStateService);
  private readonly router = inject(Router);

  // Local component state
  readonly searchQuery = signal('');
  readonly selectedEnvironment = signal<string>('');
  readonly selectedStatus = signal<string>('');
  readonly showDeleteModal = signal(false);
  readonly stackToDelete = signal<Stack | null>(null);

  // Derived from state service
  readonly stacks = this.stackState.stacks;
  readonly loading = this.stackState.loading;
  readonly error = this.stackState.error;
  readonly currentPage = this.stackState.currentPage;
  readonly totalPages = this.stackState.totalPages;
  readonly isEmpty = this.stackState.isEmpty;

  // Enums for template
  readonly StackStatus = StackStatus;
  readonly environments = ['development', 'staging', 'production'];
  readonly statusOptions = Object.values(StackStatus);

  // Computed values
  readonly hasFilters = computed(
    () =>
      this.searchQuery().length > 0 ||
      this.selectedEnvironment().length > 0 ||
      this.selectedStatus().length > 0
  );

  constructor() {
    // React to search query changes
    effect(() => {
      const query = this.searchQuery();
      this.stackState.setSearch(query);
    });

    // React to filter changes
    effect(() => {
      const environment = this.selectedEnvironment() || undefined;
      const status = this.selectedStatus() as StackStatus | undefined;
      this.stackState.setFilters({
        environment,
        status: status || undefined,
      });
    });
  }

  onRefresh(): void {
    this.stackState.refresh();
  }

  onPageChange(page: number): void {
    this.stackState.setPage(page);
  }

  onViewStack(stack: Stack): void {
    this.router.navigate(['/stacks', stack.id]);
  }

  onEditStack(stack: Stack): void {
    this.router.navigate(['/stacks', stack.id, 'edit']);
  }

  onDeleteClick(stack: Stack, event: Event): void {
    event.stopPropagation();
    this.stackToDelete.set(stack);
    this.showDeleteModal.set(true);
  }

  async confirmDelete(): Promise<void> {
    const stack = this.stackToDelete();
    if (stack) {
      const success = await this.stackState.deleteStack(stack.id);
      if (success) {
        this.closeDeleteModal();
      }
    }
  }

  closeDeleteModal(): void {
    this.showDeleteModal.set(false);
    this.stackToDelete.set(null);
  }

  onCreateStack(): void {
    this.router.navigate(['/stacks', 'new']);
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.selectedEnvironment.set('');
    this.selectedStatus.set('');
  }

  getStatusClass(status: StackStatus): string {
    const statusClasses: Record<StackStatus, string> = {
      [StackStatus.ACTIVE]: 'status-active',
      [StackStatus.CREATING]: 'status-creating',
      [StackStatus.UPDATING]: 'status-updating',
      [StackStatus.DELETING]: 'status-deleting',
      [StackStatus.FAILED]: 'status-failed',
      [StackStatus.DELETED]: 'status-deleted',
    };
    return statusClasses[status] || '';
  }

  getEnvironmentClass(environment: string): string {
    const envClasses: Record<string, string> = {
      development: 'env-dev',
      staging: 'env-staging',
      production: 'env-prod',
    };
    return envClasses[environment] || '';
  }

  trackByStackId(index: number, stack: Stack): string {
    return stack.id;
  }
}
