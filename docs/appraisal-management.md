# 査定依頼の登録・管理（2026-12-07）

- 公開一覧: `/appraisals/`。トップ写真下は最新5件。
- 管理画面: `/admin/appraisals/`。新規登録・編集・検索・公開切替に対応。
- すべて **査定依頼日 `received_date` の降順**。同日は登録日時、IDの降順で安定化する。
- 入力内容は Cloudflare D1 の `appraisal_requests` に保存する。公開APIは公開対象の査定依頼日・市町名・物件種別の3項目だけを返す。
- 新規登録は非公開が既定。掲載確認後に「公開一覧に掲載する」を選ぶ。5件未満なら実際の件数だけ表示し、架空の実績で補完しない。
- 本機能は管理画面から登録する台帳。既存のカルテ申込フォーム・通知メール経路は変更していない。既存メールからの自動取込はない。
- 公開リポジトリへ実顧客データ・秘密鍵・本番パスワードを追加しない。個人情報は管理APIだけで返し、管理画面には広告タグ・解析・共通フッターを挿入しない。

## 本番構成

- Pages: `atawi-fudosan`。GitHub main → Pages の既存公開経路を維持。
- D1: `atawi-fudosan-appraisals` (`3a57c9a1-b5b8-4918-9a06-46c9bb61976e`)。
- Production binding: `APPRAISAL_DB`。
- SQL: `migrations/0001_appraisals.sql`。既存データを削除しない追加型定義。
- Production secret: `APPRAISAL_ADMIN_PASSWORD`。管理者が20文字以上の推測されにくいパスワードを設定し、再デプロイして利用開始する。未設定・短すぎる場合はログイン不可。
- パスワードはブラウザストレージに保存しない。8時間の署名付き `Secure; HttpOnly; SameSite=Strict` セッションCookieを使用。ログイン試行はIPをハッシュ化して15分間10回まで。
- 別画面からの更新がある場合はversion不一致で保存を拒否する。新規保存はUUIDによって再試行を重複登録しない。
- 管理画面で保存するときは「DBに保存しました」を確認する。公開チェック付きの行だけが公開一覧・トップに反映される。

## 継続編集時の保護

写真と見出しの上端揃え、写真下の一覧、公開/管理画面とAPIを保持する。`index.html`の再生成で`home-hero-sidebar`・`appraisal-preview`・追加CSS/JS参照を落とさない。既存申込の番地必須条件、通知先、成功判定、計測を変更しない。

検査: `node _tools/check-property-address-policy.mjs` と `node --test tests/*.test.cjs`。登録/日付順/公開項目制限/ログイン/編集競合は `tests/appraisals.test.cjs`。テストデータはローカルのみに作成し、本番の実績として公開しない。
