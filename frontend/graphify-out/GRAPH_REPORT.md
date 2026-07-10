# Graph Report - D:\DESKTOP\TIDS_ERP_WEB\frontend  (2026-07-06)

## Corpus Check
- 8 files · ~90,187 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 44 nodes · 38 edges · 8 communities detected
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]

## God Nodes (most connected - your core abstractions)
1. `validate()` - 2 edges
2. `handleSubmit()` - 2 edges
3. `[username, setUsername]` - 1 edges
4. `[password, setPassword]` - 1 edges
5. `[showPass, setShowPass]` - 1 edges
6. `[remember, setRemember]` - 1 edges
7. `[loading, setLoading]` - 1 edges
8. `[error, setError]` - 1 edges
9. `[success, setSuccess]` - 1 edges
10. `[touched, setTouched]` - 1 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Communities

### Community 0 - "Community 0"
_Represents the UI state for a user login form, tracking input values, validation errors, loading status, and user preferences._
Cohesion: 0.1
Nodes (11): [error, setError], [loading, setLoading], [password, setPassword], passwordError, [remember, setRemember], [showPass, setShowPass], [success, setSuccess], [touched, setTouched] (+3 more)

### Community 1 - "Community 1"

Cohesion: 0.25
Nodes (6): [activeTab, setActiveTab], allMenus, [assignedMenus, setAssignedMenus], hierarchy, isAssigned, [selectedId, setSelectedId]

### Community 2 - "Community 2"
_Controls the visibility, active state, and icons of the sidebar navigation._
Cohesion: 0.33
Nodes (5): Icon, isActive, location, navigation, [sidebarOpen, setSidebarOpen]

### Community 3 - "Community 3"

Cohesion: 0.5
Nodes (3): data, Icon, stats

### Community 4 - "Community 4"
_Handles form data submission and performs input validation before processing._
Cohesion: 1.0
Nodes (2): handleSubmit(), validate()

### Community 5 - "Community 5"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 6 - "Community 6"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

### Community 7 - "Community 7"
_Unable to determine domain due to missing code entities._
Cohesion: 1.0
Nodes (0): 

## Knowledge Gaps
- **25 isolated node(s):** `[username, setUsername]`, `[password, setPassword]`, `[showPass, setShowPass]`, `[remember, setRemember]`, `[loading, setLoading]` (+20 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **Thin community `Community 4`** (2 nodes): `handleSubmit()`, `validate()`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 5`** (1 nodes): `eslint.config.js`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 6`** (1 nodes): `vite.config.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.
- **Thin community `Community 7`** (1 nodes): `vite-env.d.ts`
  Too small to be a meaningful cluster - may be noise or needs more connections extracted.