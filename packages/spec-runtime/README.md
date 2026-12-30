# spec-runtime

設計書を「実行」するパッケージです。画面仕様書のイベントを起点に、API・データ・メッセージまでを
たどり、起こりうる結末ごとに1本の経路を作ります。設計書に答えがない箇所は穴（Hole）として返します。

- `compileSpec(documents)`: 全経路、穴、通過率と、ユースケースごとの道を求めます
- `applyFix(rows, fix, answers)`: 穴への回答を設計書の行として書き戻します
- `documentFromFix(creates, answers)`: 回答から新しい設計書の中身を作ります
- `waiveHole(decisions, hole, reason)`: 扱わないと決めたことを理由つきで残します
- `toTestCases(model)`: 全経路をテスト項目表にします

UIとAIには依存しません。同じ設計書からは必ず同じ結果が出ます。文言から推測した対応づけには
`inferred: true` が付きます。
