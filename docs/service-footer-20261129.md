# 共通の不動産サービス案内

2026-11-29、ユーザーの依頼で syakuya.net の目的別フッターを不動産関連サイトに統一。会社公式、6相談サイト、2確認ツールを同じ順序・文面・配色で掲載する。アクセス件数や公開後日数は掲載しない。

会社の運営情報、地域・文化リンク、各サイトの内部ナビは保持し、相談カードと重なる旧リンクや移転済み相談室への重複リンクを整理。本文・物件・相談フォームの仕様は変更しない。

共通CSSは `.fgo-services` / `.fgo-service-card` に限定。React/Astroは UnifiedServices、総合サイトは partials の2フッター、介護サイトは templates/unified-services.html と scripts/sync-services.mjs、確認帳は dist/unified-services.mjs と generate-v2.mjs、チェッカーは public/index.html が生成元。更新時に旧案内を再追加しない。

公開前の基点: eda2ec9a2c990a0b2610df23be36e7731517dc64
