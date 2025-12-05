const cds = require('@sap/cds')

if (!cds.env.fiori.lean_draft) {
  throw new Error('"@cap-js/hdlre" only works if cds.fiori.lean_draft is enabled. Please adapt your configuration.')
}

if (cds.requires.db?.impl === '@cap-js/hdlre') {
  // Use 'hana' dialect since HDLRE/SAP IQ uses T-SQL syntax similar to HANA
  cds.env.sql.dialect = 'hana'
}

// Register build plugin for HANA Datalake Relational Engine if CDS build system is available
if (cds.build?.register) {
  const { fs, path } = cds.utils

  // Copy over build relevant cds options to the package.json of the deployer app
  const CDS_BUILD_OPTIONS = ['assert_integrity']

  cds.build.register('hdlre', class HDLREBuildPlugin extends cds.build.Plugin {
    static taskDefaults = { src: cds.env.folders.db }
    static hasTask() { return cds.requires.db?.kind === 'hdlre' }
    
    init() {
      // Different from the default build output structure
      this.task.dest = path.join(cds.root, cds.env.build.target !== '.' ? cds.env.build.target : 'gen', 'hdlre')
    }

    async build() {
      const model = await this.model()
      if (!model) return

      const promises = []
      
      // Copy package.json if it exists, otherwise create one
      if (fs.existsSync(path.join(this.task.src, 'package.json'))) {
        promises.push(this.copy(path.join(this.task.src, 'package.json')).to('package.json'))
      } else {
        const packageJson = {
          dependencies: {
            '@sap/cds': '^9',
            '@cap-js/hdlre': '^1'
          },
          scripts: { start: 'cds-deploy' }
        }

        // Propagate cds.env.features (allow-listed)
        const envFeatures = cds.env?.features ?? {}
        for (const name of CDS_BUILD_OPTIONS) {
          const val = envFeatures[name]
          if (val !== undefined) {
            packageJson.cds ??= {}
            packageJson.cds.features ??= {}
            packageJson.cds.features[name] = val
          }
        }

        if (cds.env?.requires?.db) {
          packageJson.cds ??= {}
          packageJson.cds.requires ??= {}
          packageJson.cds.requires.db = cds.env.requires.db
        }

        promises.push(this.write(packageJson).to('package.json'))
      }

      // Generate HDLRE-specific SQL files using HANA dialect
      // (HDLRE/SAP IQ uses T-SQL syntax similar to HANA)
      const hdlreSqlFiles = await cds.compile.to.sql(model, {
        dialect: 'hana',
        names: 'plain'
      })

      for (const [filename, content] of Object.entries(hdlreSqlFiles)) {
        promises.push(this.write(content).to(filename))
      }

      return Promise.all(promises)
    }
  })
}
