export const canSubmitAuth = (isSignUp: boolean, acceptedTerms: boolean, loading: boolean) =>
  !loading && (!isSignUp || acceptedTerms);