// ERP.Identity only defines the ApplicationUser model.
// All Identity DI registration (EF stores, password policies, IdentityService) is in ERP.Persistence.DependencyInjection
// to avoid a circular project reference between ERP.Identity <-> ERP.Persistence.

namespace ERP.Identity;

// This class intentionally left minimal. See ERP.Persistence.DependencyInjection.AddPersistence().
