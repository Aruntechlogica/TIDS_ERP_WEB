using System.Reflection;
using ERP.API.Controllers;

namespace ERP.API.Tests;

// The Screen Designer's Preview sends "src" only for a grid cell's list; a form field's list leaves it out.
// In this project a non-nullable query parameter is required, so a plain `string src` answered every form
// dropdown in Preview with a 400, "The src field is required".
public class DraftLookupTests
{
    [Fact]
    public void A_form_field_in_the_preview_needs_no_source()
    {
        var src = typeof(UiDesignerController).GetMethod("DraftLookup")!.GetParameters().Single(p => p.Name == "src");

        Assert.Equal(NullabilityState.Nullable, new NullabilityInfoContext().Create(src).ReadState);
    }
}
