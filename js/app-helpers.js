import { dateKey } from './tz.js';
export const keyOfNow = () => dateKey(Date.now());
