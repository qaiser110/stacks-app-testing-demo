// src/app/core/config/configuration.service.spec.ts
import { TestBed } from '@angular/core/testing';
import { ConfigurationService, AppConfiguration } from './configuration.service';

describe('ConfigurationService', () => {
  let service: ConfigurationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ConfigurationService);
  });

  afterEach(() => {
    service.reset();
  });

  describe('Initialization', () => {
    it('should be created', () => {
      expect(service).toBeTruthy();
    });

    it('should have default configuration values', () => {
      expect(service.apiUrl()).toBe('https://api.example.com');
      expect(service.useMockAPI()).toBe(false);
      expect(service.apiTimeout()).toBe(30000);
      expect(service.retryAttempts()).toBe(3);
      expect(service.enableLogging()).toBe(true);
    });

    it('should have default feature flags', () => {
      const features = service.features();
      expect(features.autoRefresh).toBe(true);
      expect(features.darkMode).toBe(false);
    });
  });

  describe('Configuration Updates', () => {
    it('should update configuration partially', () => {
      const newApiUrl = 'https://new-api.example.com';
      service.updateConfig({ apiUrl: newApiUrl });

      expect(service.apiUrl()).toBe(newApiUrl);
      expect(service.apiTimeout()).toBe(30000); // Unchanged
    });

    it('should update multiple configuration values', () => {
      service.updateConfig({
        apiUrl: 'https://test.com',
        apiTimeout: 60000,
        retryAttempts: 5,
      });

      expect(service.apiUrl()).toBe('https://test.com');
      expect(service.apiTimeout()).toBe(60000);
      expect(service.retryAttempts()).toBe(5);
    });

    it('should merge feature flags when updating', () => {
      service.updateConfig({
        features: { autoRefresh: false },
      });

      const features = service.features();
      expect(features.autoRefresh).toBe(false);
      expect(features.darkMode).toBe(false); // Unchanged
    });

    it('should not mutate original configuration object', () => {
      const originalConfig = service.configuration();
      service.updateConfig({ apiUrl: 'https://changed.com' });

      expect(originalConfig.apiUrl).toBe('https://api.example.com');
    });
  });

  describe('Toggle Methods', () => {
    it('should toggle mock API', () => {
      const initialValue = service.useMockAPI();
      service.toggleMockAPI();
      expect(service.useMockAPI()).toBe(!initialValue);

      service.toggleMockAPI();
      expect(service.useMockAPI()).toBe(initialValue);
    });

    it('should toggle feature flags', () => {
      service.toggleFeature('darkMode');
      expect(service.features().darkMode).toBe(true);

      service.toggleFeature('darkMode');
      expect(service.features().darkMode).toBe(false);
    });

    it('should toggle autoRefresh feature', () => {
      const initialValue = service.features().autoRefresh;
      service.toggleFeature('autoRefresh');
      expect(service.features().autoRefresh).toBe(!initialValue);
    });
  });

  describe('Reset', () => {
    it('should reset configuration to defaults', () => {
      service.updateConfig({
        apiUrl: 'https://custom.com',
        apiTimeout: 60000,
        features: { darkMode: true },
      });

      service.reset();

      expect(service.apiUrl()).toBe('https://api.example.com');
      expect(service.apiTimeout()).toBe(30000);
      expect(service.features().darkMode).toBe(false);
    });

    it('should reset all feature flags', () => {
      service.toggleFeature('darkMode');
      service.toggleFeature('autoRefresh');

      service.reset();

      expect(service.features().darkMode).toBe(false);
      expect(service.features().autoRefresh).toBe(true);
    });
  });

  describe('Computed Signals', () => {
    it('should react to configuration changes', () => {
      const newUrl = 'https://reactive.com';
      service.updateConfig({ apiUrl: newUrl });

      // Computed signal should immediately reflect the change
      expect(service.apiUrl()).toBe(newUrl);
    });

    it('should provide readonly access to configuration', () => {
      const config = service.configuration();

      // TypeScript should prevent mutation (compile-time check)
      // At runtime, the signal is readonly
      expect(config.apiUrl).toBe('https://api.example.com');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty update object', () => {
      const originalUrl = service.apiUrl();
      service.updateConfig({});
      expect(service.apiUrl()).toBe(originalUrl);
    });

    it('should handle undefined values in update', () => {
      service.updateConfig({
        apiUrl: undefined as any,
        apiTimeout: 5000,
      });

      expect(service.apiTimeout()).toBe(5000);
    });

    it('should handle multiple rapid updates', () => {
      service.updateConfig({ apiTimeout: 10000 });
      service.updateConfig({ apiTimeout: 20000 });
      service.updateConfig({ apiTimeout: 30000 });

      expect(service.apiTimeout()).toBe(30000);
    });
  });
});
