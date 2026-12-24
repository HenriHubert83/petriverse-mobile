const { withProjectBuildGradle } = require('expo/config-plugins');

const START = '// @generated begin petriverse-skia-build-limits';
const END = '// @generated end petriverse-skia-build-limits';

// Only the controlled Android diagnostic build enables this. Pool limits apply
// inside Ninja, where Gradle's worker limit alone does not establish a limit.
const GRADLE_BLOCK = `${START}
if (System.getenv('PETRIVERSE_BUILD_DIAGNOSTICS') == '1') {
    def petriverseSkiaPath = ':shopify_react-native-skia'
    def petriverseSkiaDslConfigured = false

    subprojects { nativeProject ->
        if (nativeProject.path == petriverseSkiaPath) {
            nativeProject.plugins.withId('com.android.library') {
                nativeProject.extensions.getByName('androidComponents').finalizeDsl { androidDsl ->
                    androidDsl.defaultConfig.externalNativeBuild.cmake.arguments.addAll([
                        '-DCMAKE_JOB_POOLS=petriverse_skia=1',
                        '-DCMAKE_JOB_POOL_COMPILE=petriverse_skia',
                        '-DCMAKE_JOB_POOL_LINK=petriverse_skia'
                    ])
                    petriverseSkiaDslConfigured = true
                }
            }
        }
    }

    gradle.projectsEvaluated {
        def skiaProject = rootProject.findProject(petriverseSkiaPath)
        if (skiaProject == null || !petriverseSkiaDslConfigured) {
            throw new GradleException('Petriverse native limit: Skia Android CMake configuration was not found.')
        }
        def nativeTasks = skiaProject.tasks.matching { it.name.startsWith('buildCMake') }.toList()
        if (nativeTasks.isEmpty()) {
            throw new GradleException('Petriverse native limit: no Skia buildCMake tasks were found.')
        }
        def verifier = new File(rootProject.projectDir.parentFile, 'scripts/verify-skia-ninja.cjs')
        if (!verifier.isFile()) {
            throw new GradleException('Petriverse native limit: the tracked Ninja verifier script is missing.')
        }
        nativeTasks.each { nativeTask ->
            def configureName = nativeTask.name.replaceFirst('^buildCMake', 'configureCMake')
            def configureTask = skiaProject.tasks.findByName(configureName)
            if (configureTask == null) {
                throw new GradleException('Petriverse native limit: configure task missing for ' + nativeTask.path)
            }
            def verifyName = 'verifyPetriversePool_' + nativeTask.name.replaceAll('[^A-Za-z0-9_]', '_')
            def verification = skiaProject.tasks.register(verifyName, Exec) {
                group = 'verification'
                description = 'Verify the Skia Ninja pool before native compilation.'
                dependsOn(configureTask)
                commandLine('node', verifier.absolutePath, skiaProject.projectDir.absolutePath, nativeTask.name)
            }
            nativeTask.dependsOn(verification)
        }
        logger.lifecycle('[Petriverse native limit] Skia compile/link pool depth 1; verification precedes each native build.')
    }
}
${END}`;

function addSkiaBuildLimits(contents) {
  const start = contents.indexOf(START);
  const end = contents.indexOf(END);
  if ((start === -1) !== (end === -1) || (start !== -1 && end < start)) {
    throw new Error('Petriverse native limit: incomplete generated Gradle block.');
  }
  const withoutExisting = start === -1
    ? contents
    : contents.slice(0, start) + contents.slice(end + END.length);
  return `${withoutExisting.trimEnd()}\n\n${GRADLE_BLOCK}\n`;
}

function withAndroidSkiaBuildLimits(config) {
  return withProjectBuildGradle(config, (androidConfig) => {
    if (androidConfig.modResults.language !== 'groovy') {
      throw new Error('Petriverse native limit requires a Groovy Android root build.gradle.');
    }
    androidConfig.modResults.contents = addSkiaBuildLimits(androidConfig.modResults.contents);
    return androidConfig;
  });
}

module.exports = withAndroidSkiaBuildLimits;
module.exports.addSkiaBuildLimits = addSkiaBuildLimits;
