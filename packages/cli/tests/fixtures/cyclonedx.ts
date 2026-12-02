import { Version } from '@cyclonedx/cyclonedx-library/Spec';
import { JsonValidator } from '@cyclonedx/cyclonedx-library/Validation';

const validator = new JsonValidator(Version.v1dot5);

export function validateCycloneDx15(document: unknown) {
    return validator.validate(JSON.stringify(document));
}
