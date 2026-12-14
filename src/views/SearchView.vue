<script setup lang="ts">
// さがす：1つの検索ボックスで、モンスター・素材・スキルなどをまとめて探す
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { PageHeader, SectionTitle, UiBadge, UiButton, UiTabs } from '@/components/ui'
import AccountButton from '@/components/AccountButton.vue'
import { loadMonsters, loadSearchIndex } from '@/data/load'
import { ALIASES } from '@/data/aliases'
import type { Monster, SearchKind } from '@/data/types'
import { groupByKind, prepareRows, search, SEARCH_KIND_LABEL, type PreparedRow } from '@/lib/search'
import { clearRecent, favorites, pageOf, recent } from '@/lib/history'
import meta from '@/data/generated/meta.json'

const route = useRoute()
const router = useRouter()

// 検索の言葉は URL（?q=）にも入れて、戻った時に同じ結果が出るようにする
const query = ref(typeof route.query.q === 'string' ? route.query.q : '')
watch(query, (q) => void router.replace({ query: q ? { q } : {} }))

const rows = shallowRef<PreparedRow[]>([])
const largeMonsters = shallowRef<Monster[]>([])
const loading = ref(true)
onMounted(async () => {
  const [index, monsters] = await Promise.all([loadSearchIndex(), loadMonsters()])
  rows.value = prepareRows(index)
  largeMonsters.value = monsters.filter((m) => m.large)
  loading.value = false
})

type Filter = 'all' | SearchKind
const filter = ref<Filter>('all')
const hits = computed(() => search(rows.value, query.value, ALIASES, undefined, 300))
const groups = computed(() => groupByKind(hits.value))
const filterOptions = computed(() => [
  { value: 'all' as Filter, label: 'すべて', count: hits.value.length },
  ...groups.value.map((g) => ({ value: g.kind as Filter, label: SEARCH_KIND_LABEL[g.kind], count: g.hits.length })),
])
watch(groups, (gs) => {
  if (filter.value !== 'all' && !gs.some((g) => g.kind === filter.value)) filter.value = 'all'
})
/** 「すべて」の時は種類ごとに8件まで。種類を選んだ時は全部 */
const shown = computed(() =>
  filter.value === 'all'
    ? groups.value.map((g) => ({ ...g, more: g.hits.length - 8, hits: g.hits.slice(0, 8) }))
    : groups.value.filter((g) => g.kind === filter.value).map((g) => ({ ...g, more: 0 })),
)

/** 大型モンスターの一覧（文字を打たずに選ぶ用）。種族ごと */
const bySpecies = computed(() => {
  const map = new Map<string, Monster[]>()
  for (const m of largeMonsters.value) {
    const key = m.species ?? 'その他'
    map.set(key, [...(map.get(key) ?? []), m])
  }
  return [...map].map(([species, list]) => ({ species, list }))
})
</script>

<template>
  <PageHeader title="さがす"><AccountButton /></PageHeader>
  <main class="body">
    <div class="search-row">
      <input
        v-model="query"
        class="input search"
        type="search"
        inputmode="search"
        enterkeyhint="search"
        placeholder="名前で探す（ひらがなでOK）"
        aria-label="さがす"
        autocomplete="off"
      />
      <RouterLink to="/lab/scan" class="camera" aria-label="カメラで読み取る">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" />
        </svg>
      </RouterLink>
    </div>

    <p v-if="loading" class="sub" role="status">読み込み中…</p>

    <!-- 検索の結果 -->
    <template v-else-if="query.trim()">
      <UiTabs v-if="hits.length" v-model="filter" :options="filterOptions" label="種類で絞る" />
      <p v-else class="sub">「{{ query }}」は見つかりませんでした。ひらがなや、名前の一部でも探せます。</p>
      <section v-for="g in shown" :key="g.kind" class="group">
        <SectionTitle>
          <template #title>{{ SEARCH_KIND_LABEL[g.kind] }}</template>
          <UiButton v-if="g.more > 0" variant="ghost" size="sm" @click="filter = g.kind">ほか {{ g.more }} 件</UiButton>
        </SectionTitle>
        <ul class="list">
          <li v-for="h in g.hits" :key="h.id">
            <RouterLink v-if="pageOf(h.kind, h.id)" :to="pageOf(h.kind, h.id)!" class="row link">{{ h.name }}</RouterLink>
            <span v-else class="row">{{ h.name }}<span class="later">ページはこれから</span></span>
          </li>
        </ul>
      </section>
    </template>

    <!-- 打つ前：お気に入り・最近見たもの・モンスター一覧 -->
    <template v-else>
      <section v-if="favorites.length" class="group">
        <SectionTitle><template #title>お気に入り</template></SectionTitle>
        <div class="chips">
          <RouterLink v-for="v in favorites" :key="v.kind + v.id" :to="pageOf(v.kind, v.id) ?? '/'" class="chip">{{ v.name }}</RouterLink>
        </div>
      </section>

      <section v-if="recent.length" class="group">
        <SectionTitle>
          <template #title>最近見たもの</template>
          <UiButton variant="ghost" size="sm" @click="clearRecent">消す</UiButton>
        </SectionTitle>
        <div class="chips">
          <RouterLink v-for="v in recent" :key="v.kind + v.id" :to="pageOf(v.kind, v.id) ?? '/'" class="chip">{{ v.name }}</RouterLink>
        </div>
      </section>

      <section class="group">
        <SectionTitle><template #title>大型モンスター</template></SectionTitle>
        <div v-for="s in bySpecies" :key="s.species" class="species">
          <p class="species-name">{{ s.species }}</p>
          <div class="chips">
            <RouterLink v-for="m in s.list" :key="m.id" :to="`/monster/${m.id}`" class="chip">{{ m.name }}</RouterLink>
          </div>
        </div>
      </section>

      <p class="sub">
        ゲームのデータは MHRice の公開データから作っています。株式会社カプコンとは関係ありません。
        <UiBadge variant="neutral">Ver{{ meta.gameVersion }}</UiBadge>
      </p>
    </template>
  </main>
</template>

<style scoped>
.body { flex: 1; overflow-y: auto; padding: 20px var(--gutter) 48px; display: flex; flex-direction: column; gap: var(--sp-item); }
.search-row { display: flex; gap: 8px; align-items: center; max-width: 720px; }
.search { flex: 1; height: 48px; font-size: 16px; }
.camera {
  width: 48px; height: 48px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid var(--btn2-border); border-radius: var(--radius-m); background: var(--btn2-bg); color: var(--btn2-text);
}
.camera:hover { background: var(--btn2-hover); }
.group { display: flex; flex-direction: column; gap: var(--sp-item); margin-top: var(--sp-item); }
.list { list-style: none; margin: 0; padding: 0; background: var(--card); border: var(--card-border); border-radius: var(--radius-m); }
.list li + li { border-top: 1px solid var(--border-weak); }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 48px; padding: 0 var(--sp-pad); color: var(--card-text); text-decoration: none; font-size: 15px; }
.row.link:hover { background: var(--card-hi); }
.later { font-size: 12px; color: var(--card-sub); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  display: inline-flex; align-items: center; min-height: 36px; padding: 0 12px; border-radius: var(--radius-s);
  background: var(--card); border: var(--card-border); color: var(--card-text); font-size: 14px; text-decoration: none;
}
.chip:hover { background: var(--card-hi); }
.species { display: flex; flex-direction: column; gap: var(--sp-line); }
.species-name { margin: 0; font-size: 12px; color: var(--text-sub); }
.sub { margin: var(--sp-item) 0 0; font-size: 12px; color: var(--text-sub); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
</style>
