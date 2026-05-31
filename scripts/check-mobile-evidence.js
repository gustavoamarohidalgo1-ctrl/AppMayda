const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const evidenceRelativePath = process.env.MOBILE_EVIDENCE_FILE || 'docs/mobile-real-test-evidence.json';
const evidencePath = path.join(rootDir, evidenceRelativePath);
const templateRelativePath = 'docs/mobile-real-test-evidence.example.json';
const templatePath = path.join(rootDir, templateRelativePath);
const required = /^(1|true|yes|on)$/i.test(String(process.env.MOBILE_EVIDENCE_REQUIRED ?? '').trim());
const failures = [];
const warnings = [];

const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const assert = (condition, message) => {
  if (!condition) {
    failures.push(message);
  }
};

const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;

const validateStatus = (status, label, strict) => {
  assert(isNonEmptyString(status), `${label}: define status.`);

  if (strict) {
    assert(status === 'passed', `${label}: debe quedar en passed para aprobar release.`);
  } else {
    assert(['passed', 'pending'].includes(status), `${label}: usa passed o pending en la plantilla.`);
  }
};

const validateRequiredChecks = (checks, strict) => {
  const requiredChecks = [
    'keyboard',
    'edgeToEdge',
    'photoPermissionCopy',
    'secureStorePersistence',
    'whatsappLaunch',
    'offlineOnlineRetry',
    'largeImageUpload',
  ];

  requiredChecks.forEach((check) => {
    assert(Object.prototype.hasOwnProperty.call(checks, check), `checks.${check}: falta evidencia.`);

    if (strict) {
      assert(checks[check] === true, `checks.${check}: debe estar en true para aprobar release.`);
    }
  });
};

const validateEvidence = (evidence, { strict }) => {
  assert(isNonEmptyString(evidence.testedAt), 'testedAt: fecha/hora requerida.');
  assert(isNonEmptyString(evidence.tester?.name), 'tester.name: responsable requerido.');
  assert(isNonEmptyString(evidence.build?.id), 'build.id: ID de build requerido.');
  assert(isNonEmptyString(evidence.build?.profile), 'build.profile: perfil EAS requerido.');
  assert(['client', 'admin', 'both'].includes(evidence.build?.appSurface), 'build.appSurface: usa client, admin o both.');
  assert(isNonEmptyString(evidence.device?.model), 'device.model: modelo Android requerido.');
  assert(isNonEmptyString(evidence.device?.androidVersion), 'device.androidVersion: version Android requerida.');
  validateStatus(evidence.maestro?.client?.status, 'maestro.client.status', strict);
  validateStatus(evidence.maestro?.admin?.status, 'maestro.admin.status', strict);
  validateRequiredChecks(evidence.checks ?? {}, strict);
  assert(Array.isArray(evidence.media) && evidence.media.length > 0, 'media: agrega al menos una captura o video.');

  if (strict) {
    const failingNotes = String(evidence.notes ?? '').match(/pendiente|fallo|fail|bloqueado/i);

    assert(!failingNotes, 'notes: no debe dejar fallos pendientes en evidencia obligatoria.');
  }
};

if (!fs.existsSync(templatePath)) {
  failures.push(`${templateRelativePath}: debe existir como plantilla de evidencia mobile.`);
}

const hasEvidence = fs.existsSync(evidencePath);

if (!hasEvidence && required) {
  failures.push(`${evidenceRelativePath}: falta evidencia mobile real y MOBILE_EVIDENCE_REQUIRED=true.`);
}

try {
  const sourcePath = hasEvidence ? evidencePath : templatePath;

  if (!hasEvidence) {
    warnings.push(`No existe ${evidenceRelativePath}; validando plantilla ${templateRelativePath}.`);
  }

  if (fs.existsSync(sourcePath)) {
    validateEvidence(readJson(sourcePath), { strict: hasEvidence });
  }
} catch (error) {
  failures.push(error instanceof Error ? error.message : 'No se pudo leer evidencia mobile.');
}

if (failures.length > 0) {
  console.error('Mobile evidence check failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

warnings.forEach((warning) => console.warn(`Warning: ${warning}`));
console.log(hasEvidence ? 'Mobile evidence check passed.' : 'Mobile evidence template check passed.');
