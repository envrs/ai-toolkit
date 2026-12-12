import type { ComputedRef, MaybeRef } from 'vue'
export type LayoutKey = string
declare module "../../../../../node_modules/.pnpm/nuxt@3.14.159_@biomejs+biome@2.2.4_@parcel+watcher@2.4.1_@types+node@20.17.24_@upstash+_1d45bdc53c2c643f8f4bab352ba23a7e/node_modules/nuxt/dist/pages/runtime/composables" {
  interface PageMeta {
    layout?: MaybeRef<LayoutKey | false> | ComputedRef<LayoutKey | false>
  }
}