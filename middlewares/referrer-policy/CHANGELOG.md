# Changelog

## Unreleased

### Changed

- **Breaking:** increase TypeScript strictness around arguments. Only affects TypeScript users. See [helmetjs/helmet#369](https://github.com/helmetjs/helmet/issues/369)
- The `ReferrerPolicyOptions` type is no longer extensible. Only affects TypeScript users who were mis-using the type

### Removed

- **Breaking:** Node 22+ is now required
- **Breaking:** the empty string is no longer a valid policy

## 2.0.0 - Unreleased

### Removed

- **Breaking:** Dropped support for old Node versions. Node 10+ is now required

## 1.2.0 - 2019-05-03

### Added

- Allow multiple values to be set. See [#7](https://github.com/helmetjs/referrer-policy/issues/7)
- Added TypeScript type definitions. See [helmetjs/helmet#188](https://github.com/helmetjs/helmet/issues/188)
- Created a changelog

### Changed

- Updated documentation

Changes in versions 1.1.0 and below can be found in [Helmet's changelog](https://github.com/helmetjs/helmet/blob/master/CHANGELOG.md).
