// src/app/core/config/configuration.service.ts
import { Injectable, signal, computed } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface AppConfiguration {
  apiUrl: string;
  useMockAPI: boolean;
  apiTimeout: number;
  retryAttempts: number;
  enableLogging: boolean;
  features: {
    autoRefresh: boolean;
    darkMode: boolean;
  };
}

@Injectable({
  providedIn: 'root',
})
export class ConfigurationService {
  private readonly config = signal<AppConfiguration>({
    apiUrl: environment.apiUrl || 'https://api.example.com',
    useMockAPI: environment.useMockAPI ?? false,
    apiTimeout: 30000,
    retryAttempts: 3,
    enableLogging: environment.production === false,
    features: {
      autoRefresh: true,
      darkMode: false,
    },
  });

  // Computed signals for derived values
  readonly apiUrl = computed(() => this.config().apiUrl);
  readonly useMockAPI = computed(() => this.config().useMockAPI);
  readonly apiTimeout = computed(() => this.config().apiTimeout);
  readonly retryAttempts = computed(() => this.config().retryAttempts);
  readonly enableLogging = computed(() => this.config().enableLogging);
  readonly features = computed(() => this.config().features);

  // Read-only access to full config
  readonly configuration = this.config.asReadonly();

  updateConfig(partial: Partial<AppConfiguration>): void {
    this.config.update((current) => ({
      ...current,
      ...partial,
      features: {
        ...current.features,
        ...(partial.features || {}),
      },
    }));
  }

  toggleMockAPI(): void {
    this.config.update((current) => ({
      ...current,
      useMockAPI: !current.useMockAPI,
    }));
  }

  toggleFeature(featureName: keyof AppConfiguration['features']): void {
    this.config.update((current) => ({
      ...current,
      features: {
        ...current.features,
        [featureName]: !current.features[featureName],
      },
    }));
  }

  reset(): void {
    this.config.set({
      apiUrl: environment.apiUrl || 'https://api.example.com',
      useMockAPI: environment.useMockAPI ?? false,
      apiTimeout: 30000,
      retryAttempts: 3,
      enableLogging: environment.production === false,
      features: {
        autoRefresh: true,
        darkMode: false,
      },
    });
  }
}
