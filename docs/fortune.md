[< すにゃbot](README.md)

# 運試し機能

運試しができる機能です.

## 詳細機能一覧

| 詳細機能 | 概要 |
|---|---|
| [おみくじ](#おみくじ) | おみくじが引ける |
| [キャラクター授与](#キャラクター授与) | キャラクターを授かる |
| [コイントス](#コイントス) | To be continued... |
| [ダイス](#ダイス) | To be continued... |

## おみくじ
1日1回のおみくじを引くことができます.\
同日に2回以上引いても同じ結果が表示されます.\
生成には[gemini](https://gemini.google/about/?hl=ja)を利用しています.\
~~夜の時間帯はgemini APIが過負荷で稼働してくれないことが稀によくあります~~

<details open>
<summary>スラッシュコマンド</summary>

`/fortune _omikuji`

</details>

<details open>
<summary>テキストチャンネル</summary>

1. すにゃbotをメンション
1. __[メニューで操作]__ ボタンを押下
1. メニューから __[運試し]__ を押下
1. メニューから __[おみくじを引く]__ を押下

</details>

<details open>
<summary>アクティビティ</summary>

1. アクティビティを起動
1. 上部の __[運試し]__ を押下
1. __[おみくじを引く]__ ボタンを押下

</details>

## キャラクター授与
おみくじの結果であるラッキーキャラクターを, 読み上げキャラクターとして設定します.\
同日におみくじを引いていない場合は利用できません.\
先におみくじを引いてください.

<details open>
<summary>スラッシュコマンド</summary>

`/fortune _character`

</details>

<details open>
<summary>テキストチャンネル</summary>

1. すにゃbotをメンション
1. __[メニューで操作]__ ボタンを押下
1. メニューから __[運試し]__ を押下
1. メニューから __[キャラクターを授かる]__ を押下

</details>

<details open>
<summary>アクティビティ</summary>

未実装

</details>

## コイントス
To be continued...

## ダイス
To be continued...