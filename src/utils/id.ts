import { nanoid } from 'nanoid';
import { v4 as uuidv4 } from 'uuid';

export const generateTrailId = (): string => uuidv4();
export const generateBreadcrumbId = (): string => nanoid(8);
