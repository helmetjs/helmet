# Changelog

## Unreleased

### Changed

- **Breaking:** increase TypeScript strictness around arguments. Only affects TypeScript users. See [helmetjs/helmet#369](https://github.com/helmetjs/helmet/issues/369)
- The `CrossOriginResourcePolicyOptions` type is no longer extensible. Only affects TypeScript users who were mis-using the type

### Removed

- **Breaking:** Node 22+ is now required

## 0.3.0 - 2021-04-17

### Added

- Added support for the `cross-origin` policy

## 0.2.1 - 2020-12-22

### Fixed

- Fixed incorrect example in README

## 0.2.0 - 2019-07-17

### Added

- Added TypeScript type definitions. See [#2](https://github.com/helmetjs/cross-origin-resource-policy/pull/2) and [helmetjs/helmet#188](https://github.com/helmetjs/helmet/issues/188)
- Created a changelog
- Added some additional package metadata: homepage, email for bug reports, and a list of supported Node versions

### Changed

- Excluded some files from npm package

This changelog was started in version 0.2.0.
