using System.Xml.Linq;
using ERP.API.Reporting;

namespace ERP.API.Tests;

// The invoice print template embeds an Oracle connection this FastReport build can't load; the API registers
// the data itself. The cleaned template must keep everything else and point the bands at the API's data.
public class ReportTemplateTests
{
    private const string Frx = """
        <?xml version="1.0" encoding="utf-8"?>
        <Report ScriptLanguage="CSharp">
          <Dictionary>
            <OracleDataConnection Name="Connection" ConnectionString="secret">
              <TableDataSource Name="Table" Alias="Invoice" DataType="System.Int32" Enabled="true" SelectCommand="SELECT 1 FROM DUAL"/>
              <TableDataSource Name="Table1" Alias="Currency" DataType="System.Int32" Enabled="true" SelectCommand="SELECT 2 FROM DUAL"/>
            </OracleDataConnection>
            <Parameter Name="From_Doc" DataType="System.String"/>
          </Dictionary>
          <ReportPage Name="Page1">
            <DataBand Name="Data1" DataSource="Table"><TextObject Name="T1" Text="[Invoice.INVH_NO]"/></DataBand>
            <DataBand Name="Data2" DataSource="Other"/>
          </ReportPage>
        </Report>
        """;

    [Fact]
    public void The_embedded_connection_goes_and_the_bands_use_the_registered_data()
    {
        var doc = XDocument.Parse(ReportTemplate.WithoutEmbeddedConnections(Frx));

        Assert.Empty(doc.Descendants().Where(e => e.Name.LocalName.EndsWith("DataConnection")));
        Assert.DoesNotContain("secret", doc.ToString());
        var bands = doc.Descendants("DataBand").ToDictionary(b => b.Attribute("Name")!.Value, b => b.Attribute("DataSource")!.Value);
        Assert.Equal("Invoice", bands["Data1"]);
        Assert.Equal("Other", bands["Data2"]);                                         // not one of the connection's tables
        Assert.NotNull(doc.Descendants("Parameter").SingleOrDefault());                 // the rest of the dictionary stays
        Assert.Equal("[Invoice.INVH_NO]", doc.Descendants("TextObject").Single().Attribute("Text")!.Value);
    }

    [Fact]
    public void A_template_without_a_connection_is_left_as_it_is()
    {
        const string plain = "<Report><ReportPage Name=\"P\"/></Report>";
        Assert.Equal(plain, ReportTemplate.WithoutEmbeddedConnections(plain));
    }

    [Fact]
    public void The_shipped_invoice_template_cleans_up()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "Reports", "RptInvoice.frx");
        if (!File.Exists(path)) return;   // the template is copied with the API's output
        var doc = XDocument.Parse(ReportTemplate.WithoutEmbeddedConnections(File.ReadAllText(path)));
        Assert.Empty(doc.Descendants().Where(e => e.Name.LocalName.EndsWith("DataConnection")));
        Assert.DoesNotContain(doc.Descendants().Attributes("DataSource"), a => a.Value == "Table");
    }
}
