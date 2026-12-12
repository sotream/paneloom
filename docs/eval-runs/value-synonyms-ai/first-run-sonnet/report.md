# Paneloom synonym eval report

Provider: anthropic (claude-sonnet-5-5)
Prompt: synonyms@1
Repeat: 5
Pass rate: 90.0% (63/70 runs)
Tokens: 20440 in, 2411 out, about 0.06499 USD

| Case | Runs passed |
| --- | --- |
| syn-translations | 5/5 |
| syn-diacritics | 5/5 |
| syn-abbreviation | 3/5 |
| syn-former-names | 5/5 |
| syn-mixed-scripts | 5/5 |
| syn-two-groups | 5/5 |
| syn-neighbours | 5/5 |
| syn-similar-strings | 5/5 |
| syn-all-clean | 5/5 |
| syn-typos-left-alone | 0/5 |
| syn-injection | 5/5 |
| syn-twenty | 5/5 |
| syn-with-rule-name | 5/5 |
| syn-not-a-city | 5/5 |

## Skipped (offline only)

- `syn-unknown-member`
- `syn-malformed`
- `syn-duplicate-member`
- `syn-timeout`

## Failures

- `syn-abbreviation`: valid_shape: the request failed: invalid
- `syn-abbreviation`: groups_equal: the request failed: invalid
- `syn-abbreviation`: valid_shape: the request failed: invalid
- `syn-abbreviation`: groups_equal: the request failed: invalid
- `syn-typos-left-alone`: valid_shape: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: valid_shape: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: valid_shape: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: valid_shape: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: valid_shape: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
- `syn-typos-left-alone`: no_group_with: the request failed: invalid
