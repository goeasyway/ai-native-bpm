/** @type {import('next').NextConfig} */
module.exports = {
  // 生产构建时把规则库和 Prompt 作为文件打包进去，否则线上读不到
  outputFileTracingIncludes: {
    '/api/processes': ['./rules/**/*', './prompts/**/*'],
  },
}
