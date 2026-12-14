# guoapp 模块合集

guoapp 站源模块的合集仓库，一个仓库发布多个模块。

## 目录结构

每个模块占用根目录下的一个子目录，目录名与模块标识相同：

```
<id>/
  manifest.json
  main.js
```

索引仓库 [zhao-zg/index](https://github.com/zhao-zg/index) 取本仓库最新 Release 的文件：根目录没有 `manifest.json` 与 `main.js` 时，会扫描第一层子目录逐个上架，因此新增模块只需增加一个目录。

## 发版

标签形如 `v1.0.0`，须在 GitHub 上创建 Release。索引取最新 Release，模块目录内 `manifest.json` 的 `version` 用于商店展示，不要求与标签一致。

## 来源

- 站源整合包（Hopeapp 133 个站源）中的模块，文本统一为 UTF-8；超长行按字符串拼接或对象换行展开，语义不变。
- 原 zhao-zg 自有模块：`jinying`、`mdzy`、`mg`、`uku`、`zy360`，以及由 4kvm 仓库迁移来的 `fourkvm`。

内置站源 `hongguo`、`zhibo` 不在本仓库，构建安装包时分别从各自仓库根目录获取。
