import { crmOptions, crmRequest } from '@/server/crm-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = crmRequest;
export const OPTIONS = crmOptions;
export const POST = crmRequest;
export const PATCH = crmRequest;
export const DELETE = crmRequest;
