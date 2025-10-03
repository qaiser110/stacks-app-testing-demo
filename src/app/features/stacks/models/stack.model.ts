// src/app/features/stacks/models/stack.model.ts

export enum StackStatus {
  CREATING = 'CREATING',
  ACTIVE = 'ACTIVE',
  UPDATING = 'UPDATING',
  DELETING = 'DELETING',
  FAILED = 'FAILED',
  DELETED = 'DELETED',
}

export enum ResourceType {
  EC2 = 'EC2',
  S3 = 'S3',
  RDS = 'RDS',
  LAMBDA = 'LAMBDA',
  VPC = 'VPC',
}

export interface Resource {
  id: string;
  type: ResourceType;
  name: string;
  configuration: Record<string, unknown>;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface EC2Configuration {
  instanceType: string;
  ami: string;
  keyPair?: string;
  securityGroups: string[];
  subnet?: string;
  publicIp: boolean;
}

export interface S3Configuration {
  bucketName: string;
  region: string;
  versioning: boolean;
  encryption: boolean;
  publicAccess: boolean;
}

export interface Stack {
  id: string;
  name: string;
  description: string;
  status: StackStatus;
  resources: Resource[];
  tags: Record<string, string>;
  owner: string;
  createdAt: Date;
  updatedAt: Date;
  region: string;
  environment: 'development' | 'staging' | 'production';
}

export interface CreateStackRequest {
  name: string;
  description: string;
  resources: Omit<Resource, 'id' | 'status' | 'createdAt' | 'updatedAt'>[];
  tags?: Record<string, string>;
  region: string;
  environment: 'development' | 'staging' | 'production';
}

export interface UpdateStackRequest {
  name?: string;
  description?: string;
  resources?: Omit<Resource, 'id' | 'status' | 'createdAt' | 'updatedAt'>[];
  tags?: Record<string, string>;
}

export interface PatchStackRequest {
  status?: StackStatus;
  tags?: Record<string, string>;
}

export interface StackListResponse {
  stacks: Stack[];
  total: number;
  page: number;
  pageSize: number;
}

export interface StackQueryParams {
  page?: number;
  pageSize?: number;
  status?: StackStatus;
  environment?: string;
  search?: string;
  sortBy?: 'name' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}
