import type { PlatformBridge } from './PlatformBridge';
import { androidBridge } from './androidBridge';
import { webBridge } from './webBridge';
import { features } from '../config/features';

export const platform: PlatformBridge =
  (features.nativeAndroidBridge ? androidBridge() : null) ?? webBridge;

export type { PlatformBridge, MediaMeta } from './PlatformBridge';
