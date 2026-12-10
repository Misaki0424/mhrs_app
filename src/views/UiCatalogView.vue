<script setup lang="ts">
// 部品の見本帳（開発中だけ開ける：/ui）。部品を足したら、ここにも並べる
import { ref } from 'vue'
import { IconTile, PageHeader, SectionTitle, UiBadge, UiButton, UiCard, UiSegmented, UiTabs } from '@/components/ui'
import AppMark from '@/components/AppMark.vue'

const seg = ref<'new' | 'popular'>('new')
const tab = ref<'weapon' | 'armor' | 'skill'>('weapon')
const colors = [
  ['--bg', '地'], ['--bg-deep', '沈んだ地'], ['--surface', '面'], ['--surface-2', '入力欄・選択'],
  ['--border', '区切り線'], ['--border-strong', 'ふち'], ['--text', '本文'], ['--text-sub', '補足'],
  ['--accent', 'オレンジ'], ['--accent-soft', 'オレンジの地'], ['--paper', 'カードの地'], ['--ink', 'カードの文字'], ['--danger', '危険'],
]
</script>

<template>
  <div class="cat">
    <PageHeader title="部品の見本帳">
      <UiButton variant="primary">＋ 主な操作</UiButton>
    </PageHeader>
    <div class="body">
      <SectionTitle><template #title>色</template></SectionTitle>
      <div class="swatches">
        <div v-for="[v, n] in colors" :key="v" class="sw">
          <span class="chip" :style="{ background: `var(${v})` }"></span>
          <span class="sw-n">{{ n }}</span><code>{{ v }}</code>
        </div>
      </div>

      <SectionTitle><template #title>文字</template></SectionTitle>
      <div class="type">
        <h1 class="h1">画面の名前（太字 20px）</h1>
        <p class="body-t">本文は 13px。字体は Noto Sans JP の1種類だけ。</p>
        <p class="sub">補足は 11〜12px の控えめな色。</p>
      </div>

      <SectionTitle>
        <template #title>見出し（区切り）</template>
        <UiButton variant="ghost" size="sm">すべて見る</UiButton>
      </SectionTitle>

      <SectionTitle><template #title>ボタン</template></SectionTitle>
      <div class="row">
        <UiButton variant="primary">保存</UiButton>
        <UiButton>キャンセル</UiButton>
        <UiButton variant="ghost">あとで</UiButton>
        <UiButton variant="danger">削除</UiButton>
        <UiButton variant="primary" size="sm">小さい</UiButton>
        <UiButton variant="primary" size="lg">大きい</UiButton>
        <UiButton variant="primary" disabled>使えない</UiButton>
      </div>

      <SectionTitle><template #title>カード</template></SectionTitle>
      <div class="cards">
        <UiCard variant="paper" to="/ui">
          <strong class="display">カードの題</strong>
          <span class="ink-sub">paper＝アプリの中の「物」</span>
        </UiCard>
        <UiCard to="/ui">
          <strong>surface のカード</strong>
          <span class="sub">読む場所・入力のまわり</span>
        </UiCard>
      </div>

      <SectionTitle><template #title>アイコン札・ロゴ</template></SectionTitle>
      <div class="row">
        <IconTile><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z" /><path d="M9 13h7M9 17h5" /></svg></IconTile>
        <IconTile size="sm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z" /></svg></IconTile>
        <AppMark :size="56" />
        <AppMark :size="32" />
      </div>

      <SectionTitle><template #title>ラベル・切り替え・タブ</template></SectionTitle>
      <div class="row">
        <UiBadge variant="accent">おすすめ</UiBadge>
        <UiBadge variant="info">青</UiBadge>
        <UiBadge variant="warm">赤</UiBadge>
        <UiBadge variant="danger">非表示</UiBadge>
        <UiBadge>その他</UiBadge>
      </div>
      <div class="row">
        <UiSegmented v-model="seg" label="並び順" :options="[{ value: 'new', label: '新着' }, { value: 'popular', label: '人気' }]" />
      </div>
      <UiTabs
        v-model="tab"
        label="種類"
        :options="[{ value: 'weapon', label: '武器', count: 5 }, { value: 'armor', label: '防具', count: 2 }, { value: 'skill', label: 'スキル', count: 0 }]"
      />
    </div>
  </div>
</template>

<style scoped>
.cat { height: 100%; display: flex; flex-direction: column; }
.body { flex: 1; overflow-y: auto; padding: 24px var(--gutter) 48px; display: flex; flex-direction: column; gap: 16px; max-width: 900px; }
.body > .ui-section { margin-top: 16px; }
.swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
.sw { display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
.chip { height: 44px; border-radius: var(--radius-s); border: 1px solid var(--border); }
.sw-n { font-weight: 700; }
code { font-size: 11px; color: var(--text-sub); }
.type { display: flex; flex-direction: column; gap: 6px; }
.h1 { margin: 0; font-size: 20px; }
.body-t { margin: 0; font-size: 13px; }
.sub { margin: 0; font-size: 12px; color: var(--text-sub); }
.ink-sub { font-size: 12px; color: var(--ink-sub); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
</style>
