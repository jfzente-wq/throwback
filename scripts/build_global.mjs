name: Build Global Database

on:
  workflow_dispatch:
    inputs:
      years:
        description: "Year or range (e.g. 1985 or 1959-2026)"
        required: true
        default: "1985"
      commit_results:
        description: "Commit data/ files to main (use false for 1985 test)"
        type: boolean
        required: true
        default: false

permissions:
  contents: write

jobs:
  build-global:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Restore API cache
        uses: actions/cache@v4
        with:
          path: .cache/throwback
          key: throwback-global-cache-${{ github.run_id }}
          restore-keys: |
            throwback-global-cache-

      - name: Run Global pipeline
        env:
          TIDAL_CLIENT_ID: ${{ secrets.TIDAL_CLIENT_ID }}
          TIDAL_CLIENT_SECRET: ${{ secrets.TIDAL_CLIENT_SECRET }}
          YOUTUBE_API_KEY: ${{ secrets.YOUTUBE_API_KEY }}
        run: node scripts/build_global.mjs --years "${{ inputs.years }}"

      - name: Upload Global output artifact
        uses: actions/upload-artifact@v4
        with:
          name: global-output-${{ inputs.years }}
          path: |
            data/global.json
            data/review.json
            data/blocklist.json
            data/report.md

      - name: Commit data files to repo
        if: ${{ inputs.commit_results }}
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add data/global.json data/review.json data/blocklist.json data/report.md
          git diff --staged --quiet || git commit -m "Update Global song database (${{ inputs.years }})"
          git push
