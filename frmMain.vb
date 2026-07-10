Imports Microsoft.Win32
Imports System.Security.Cryptography
Imports System.Text

#If Oracle = "Managed" Then
Imports Oracle.ManagedDataAccess.Client
#Else
Imports Oracle.DataAccess.Client
#End If
Imports DevComponents.DotNetBar
Imports System.Reflection
Imports System.Data
Imports System.IO
Imports Janus.Windows.GridEX
Imports ERPCommon
Imports System.Xml
Imports OBRNMAIN
Imports System.Runtime.InteropServices
Imports System.Threading
Imports System.Threading.Tasks
Imports System.Drawing
Imports NickAc.ModernUIDoneRight
Imports NickAc.ModernUIDoneRight.Forms
Imports NickAc.ModernUIDoneRight.Objects
Imports NickAc.ModernUIDoneRight.Objects.Interaction
Imports NickAc.ModernUIDoneRight.Objects.MenuItems

Public Class frmMain
    Inherits mySuperForm

    Dim flag As Boolean = False
    'Dim wndTitle As String = " Document Printing Screen.."
    Private FROMFM As Boolean = False
    Public selectedMenu As User.Menu
    Dim tmrTimeNew As Timer

    Private openTabs As New SortedDictionary(Of String, TabItem)
    Private defaultTabs As New SortedDictionary(Of String, DataRow)

    Shared bytKey As Byte()
    Shared bytIV As Byte()
    Shared cErpMenu As New clsErpMenu

    Private Sub frmMain_FormClosed(ByVal sender As Object, ByVal e As System.Windows.Forms.FormClosedEventArgs) Handles Me.FormClosed
        Try
            Me.Cursor = Cursors.WaitCursor
            If Not NotifyIcon1 Is Nothing Then
                Me.NotifyIcon1.Visible = False

            End If
            ' Me.Enabled = False
            Dim dtMenu As New DataTable("ADM_MENU")
            Dim dtMenus As New DataTable
            Dim dtUserLocn As New DataTable("ADMLOCN")
            Parallel.Invoke(Sub() deleteIsoStorage(),
                Sub() LoadADM_Menu(dtMenu),
                            Sub() LoadCacheMenus(dtMenus),
                            Sub() LoadUserLocn(dtUserLocn, "ADMLOCN"),
                            Sub() OBRNMAIN.clsData.create_adm_app_settings(oraCon),
                            Sub()
                                Dim cmd As OracleCommand
                                cmd = New OracleCommand("UPDATE ADM_USER_SESSION SET USS_LOGOUT_DT=SYSDATE,USS_LOGIN_STATUS='L' WHERE USS_UNQ_ID='" & lgtime & "'", oraCon)
                                cmd.ExecuteNonQuery()
                            End Sub)

        Catch ex As Exception
        Finally
            Me.Hide()
            Try
                If Not NotifyIcon1 Is Nothing Then
                    Me.NotifyIcon1.Visible = False

                End If
            Catch ex As Exception

            End Try

            GC.Collect()
            GC.WaitForPendingFinalizers()
            GC.Collect()
            Application.ExitThread()
        End Try
    End Sub

    Private Sub ThreadExit(sender As Object, args As System.EventArgs)
        If NotifyIcon1 Is Nothing Then Exit Sub
        Me.NotifyIcon1.Visible = False
        Me.NotifyIcon1.Dispose()
        Me.NotifyIcon1 = Nothing
    End Sub

    Private Class NEWTAB
        Public TBID As String
    End Class

    Private Sub SetCompany()
        Try
            COLCODE = OBRNMAIN.clsData.GetStringValue(oraCon, "SELECT COMP_BACKGND_COLOR FROM FM_COMPANY  Where COMP_CODE ='" & objUser.CompanyLoggedInto.CompCode & "'")

        Catch ex As Exception
            COLCODE = "#708090"
        End Try



        Me.RibbonControl1.Expanded = True
        Me.RibbonControl1.TitleText = (modMain.objUser.CompanyLoggedInto.CompCode & " - " & modMain.objUser.CompanyLoggedInto.CompName)
        Me.RibbonControl1.AutoScroll = True

        '     Me.lblUser.Text = modMain.objUser.UserId
        '    Me.lblTime.Text = "Login time : " & modMain.lgtime.Substring(0, &H17)
        '  Me.lblCompany.Text = (modMain.objUser.CompanyLoggedInto.CompCode & " - " & modMain.objUser.CompanyLoggedInto.CompName)
        '   Me.lblConnectedto.Text = "Connected Server : " & clsData.readConfigFile("DBMACHINE")
        ' Me.Text = modMain.objUser.CompanyLoggedInto.CompName
        ' StyleManager1.ManagerColorTint = ColorTranslator.FromHtml(modMain.COLCODE)
        '  Me.StyleManager1.ManagerStyle = If((modMain.objUser.CompanyLoggedInto.CompCode <> "001"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "002"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "003"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "004"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "005"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "006"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "007"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "008"), eStyle.VisualStudio2010Blue, eStyle.Office2007Black), eStyle.Office2010Blue), eStyle.Windows7Blue), eStyle.Office2007VistaGlass), eStyle.Office2007Blue), eStyle.Office2010Silver), eStyle.VisualStudio2010Blue), eStyle.Office2010Black)


    End Sub

    Private Sub LoadReminder()

        Try
            Dim F1 As Form
            Dim currAsmPath As String = Path.GetDirectoryName([Assembly].GetEntryAssembly.Location)
            Dim m_strAssemblyPath As String
            Dim m_strAssemblyName As String = ""
            m_strAssemblyName = "txnReminder.exe"

            If dbprpath <> "" Then m_strAssemblyPath = Path.Combine(currAsmPath, dbprpath & "\") Else m_strAssemblyPath = currAsmPath
            m_strAssemblyPath = Path.Combine(m_strAssemblyPath, m_strAssemblyName)
            If File.Exists(m_strAssemblyPath) Then
                Dim SampleAssembly As [Assembly]
                SampleAssembly = [Assembly].LoadFrom(m_strAssemblyPath)
                Dim args(2) As Object
                args(0) = oraCon
                args(1) = objUser
                args(2) = New User.Menu



                F1 = CType(Activator.CreateInstance(SampleAssembly.GetType("txtReminder.MainForm"), args, BindingFlags.NonPublic Or BindingFlags.Instance), Form)
                F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None

                F1.WindowState = FormWindowState.Normal
                Me.Cursor = Cursors.Default

                F1.TopLevel = False
                F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
                F1.Dock = DockStyle.Fill
                Dim tb As New DevComponents.DotNetBar.TabItem
                tb.Text = "Calendar"

                tb.CloseButtonVisible = False
                Dim attTbPanel As New DevComponents.DotNetBar.TabControlPanel
                tb.AttachedControl = attTbPanel
                attTbPanel.Dock = DockStyle.Fill
                attTbPanel.Visible = True
                Me.TabControl1.Tabs.Add(tb)

                F1.TopLevel = False
                F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
                F1.Dock = DockStyle.Fill
                attTbPanel.Controls.Add(F1)
                F1.Parent = attTbPanel
                F1.Show()
                F1.Select()
                F1.Show()
                F1.Focus()
                Me.TabControl1.Tabs.Add(tb)
                ' TabControlPanel2.PerformClick()
                'TabControlPanel2.PerformClick()
                'TabControlPanel2.PerformClick()
            End If

        Catch ex As Exception
            System.IO.File.AppendAllText("ERRORINFO", Date.Now & " :-" & ex.ToString & vbCrLf)
            'TabControlPanel2.Visible = False

        End Try
    End Sub


    Private Sub Load_DefaultTabs()

        For Each d As DataRow In defaultTabs.Values
            Try
                Dim F1 As Form
                Dim currAsmPath As String = Path.GetDirectoryName([Assembly].GetEntryAssembly.Location)
                Dim m_strAssemblyPath As String
                Dim m_strAssemblyName As String = ""
                m_strAssemblyName = d.Item("MENU_ACTION").Substring(0, d.Item("MENU_ACTION").IndexOf(".")) & ".exe"
                Dim tb As New DevComponents.DotNetBar.TabItem
                tb.Text = d.Item("MENU_SCR_NAME")
                tb.CloseButtonVisible = False
                Dim attTbPanel As New DevComponents.DotNetBar.TabControlPanel
                tb.AttachedControl = attTbPanel
                attTbPanel.Dock = DockStyle.Fill
                attTbPanel.Visible = True
                Me.TabControl1.Tabs.Add(tb)

                If dbprpath <> "" Then m_strAssemblyPath = Path.Combine(currAsmPath, dbprpath & "\") Else m_strAssemblyPath = currAsmPath
                m_strAssemblyPath = Path.Combine(m_strAssemblyPath, m_strAssemblyName)
                If File.Exists(m_strAssemblyPath) Then
                    Dim SampleAssembly As [Assembly]
                    SampleAssembly = [Assembly].LoadFrom(m_strAssemblyPath)
                    Dim args(2) As Object
                    args(0) = oraCon
                    args(1) = objUser
                    args(2) = New User.Menu

                    F1 = CType(Activator.CreateInstance(SampleAssembly.GetType(d.Item("MENU_ACTION")), args), Form)
                    F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None

                    F1.WindowState = FormWindowState.Normal
                    Me.Cursor = Cursors.Default

                    F1.TopLevel = False
                    F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
                    F1.Dock = DockStyle.Fill
                    attTbPanel.Controls.Add(F1)
                    F1.Parent = attTbPanel
                    F1.Show()
                    F1.Select()
                End If

            Catch ex As Exception

            End Try

        Next
    End Sub

    Private Sub Form1_Load(ByVal sender As Object, ByVal e As System.EventArgs) Handles Me.Load
        Try


            Parallel.Invoke(Sub()
                                AddHandler Application.ThreadExit, AddressOf ThreadExit
                                'Send the password to the CreateKey function.
                                bytKey = cErpMenu.CreateKey("SANTOSIVAMWAYPOINTSYSTEMS2013@#$%^&*()!")
                                'Send the password to the CreateIV function.
                                bytIV = cErpMenu.CreateIV("SANTOSIVAMWAYPOINTSYSTEMS2013@#$%^&*()!")
                            End Sub)

            Dim BLNTRUE As Boolean = True



                                Try
                ' If File.Exists(".\Logo.png") Then Me.PictureBox2.BackgroundImage = System.Drawing.Image.FromFile(".\Logo.png")

            Catch ex As Exception

                                End Try
                                CheckForIllegalCrossThreadCalls = False


            Parallel.Invoke(Sub() LoadMenus())

            SetCompany()

            LoadReminder()

            LoadChart()

            Parallel.Invoke(Sub() Load_DefaultTabs())


            Dim strQry As String

                                Parallel.Invoke(Sub()
                                                    strQry = ("SELECT UC_COMP_CODE,COMP_NAME FROM ADM_USER_COMP,FM_COMPANY WHERE UC_USER_ID='" & modMain.objUser.UserId & "'  AND UC_COMP_CODE=COMP_CODE AND COMP_FRZ_FLAG='N' ORDER BY UC_COMP_CODE")
                                                    Try

                                                        'For Each DROW As DataRow In clsData.getInfoAsDataTable(modMain.oraCon, strQry).Rows

                                                        'Next

                                                        Dim collection As IEnumerable(Of DataRow) = clsData.getInfoAsDataTable(modMain.oraCon, strQry).AsEnumerable().Cast(Of DataRow)()

                                                        For Each drow As DataRow In clsData.getInfoAsDataTable(modMain.oraCon, strQry).Rows
                                                            Dim BTN As New ButtonItem(drow.Item(0), (drow.Item(0) & " - " & drow.Item(1).ToString.Replace("&", "&&")))
                                                            Dim tlbtn As New ToolStripButton()
                                                            tlbtn.Text = (drow.Item(0) & " - " & drow.Item(1).ToString.Replace("&", "&&"))
                                                            tlbtn.Tag = drow.Item(0)
                                                            SwitchCompanyToolStripMenuItem.DropDownItems.Add(tlbtn)
                                                            BTN.Tag = drow.Item(0)

                                                            Me.BtnComp.SubItems.Add(BTN)
                                                            AddHandler BTN.Click, New EventHandler(AddressOf Me.BtnComp_Click)
                                                            AddHandler tlbtn.Click, New EventHandler(AddressOf Me.BtnComp_Click)
                                                        Next

                                                        LoadReminder()

                                                    Catch

                                                    End Try
                                                End Sub)

                                strQry = "SELECT ACTF_FILE_NAME FROM ADM_COPY_TMP_FILES"
                                Try
                                    'Dim collection As IEnumerable(Of DataRow) = clsData.getInfoAsDataTable(modMain.oraCon, strQry).AsEnumerable().Cast(Of DataRow)()

                                    Dim dtable As DataTable = clsData.getInfoAsDataTable(modMain.oraCon, strQry)

                                    Dim pp As ParallelProcessor(Of DataRow) = New ParallelProcessor(Of DataRow)(dtable.Rows.Count, Sub(drow)

                                                                                                                                       Dim FLETMP As String = Path.Combine((Assembly.GetEntryAssembly.Location.Substring(0, Assembly.GetEntryAssembly.Location.LastIndexOf("\")).TrimEnd(New Char(0 - 1) {}) & "\"), drow.Item(0))
                                                                                                                                       Try
                                                                                                                                           If File.Exists(FLETMP) Then
                                                                                                                                               File.Delete(Path.Combine(Path.GetTempPath, drow.Item(0)))
                                                                                                                                               System.Threading.Thread.SpinWait(100)
                                                                                                                                               File.Copy(FLETMP, Path.Combine(Path.GetTempPath, drow.Item(0)))
                                                                                                                                           End If
                                                                                                                                       Catch ex As Exception

                                                                                                                                       End Try

                                                                                                                                   End Sub)

                                    pp.ForEach(dtable.Rows.GetEnumerator)




                                Catch
                                End Try

                                Timer1.Start()


        Catch ex As Exception
            OBRNMAIN.clsMessage.showMessage(ex, modMain.objUser.CompanyLoggedInto.CompName)
        Finally


            Me.ResumeLayout()

            Cursor = Cursors.Default



        End Try
    End Sub
    Private Sub LoadChart()
        Try
            Dim f1 As New Form

            Dim browser As New WebBrowser
            browser.Dock = DockStyle.Fill
            browser.Visible = True
            f1.Controls.Add(browser)

            f1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None

            f1.WindowState = FormWindowState.Normal
            Me.Cursor = Cursors.Default

            F1.TopLevel = False
            F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
            F1.Dock = DockStyle.Fill
            Dim tb As New DevComponents.DotNetBar.TabItem
            tb.Text = "Dashboard"

            tb.CloseButtonVisible = False
            Dim attTbPanel As New DevComponents.DotNetBar.TabControlPanel
            tb.AttachedControl = attTbPanel
            attTbPanel.Dock = DockStyle.Fill
            attTbPanel.Visible = True
            Me.TabControl1.Tabs.Add(tb)

            F1.TopLevel = False
            F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
            F1.Dock = DockStyle.Fill
            attTbPanel.Controls.Add(F1)
            F1.Parent = attTbPanel
            F1.Show()
            F1.Select()
            F1.Show()
            F1.Focus()
            Me.TabControl1.Tabs.Add(tb)

            If (Not UserBase.GetMenuObject("CHARTMENU") Is Nothing) Then
                browser.Navigate(clsData.readConfigFile("CHARTURL").Replace(":USERID", modMain.objUser.UserId).Replace(":COMPCODE", modMain.objUser.CompanyLoggedInto.CompCode).Replace(":COMP_CODE", modMain.objUser.CompanyLoggedInto.CompCode))
                '   Me.WebBrowser1.set_Visible(True)
                '  Me.GroupBox1.set_Visible(True)
            End If
            tb.PerformClick()
        Catch exception1 As Exception
            'ProjectData.SetProjectError(exception1)
            'File.AppendAllText("ERRORINFO", (Conversions.ToString(DateTime.Now) & " :-" & exception1.ToString & ChrW(13) & ChrW(10)))
            'ProjectData.ClearProjectError
        End Try
    End Sub




    Dim tabad As Boolean
    Dim tabactive As Boolean
    Dim TBDOC As Boolean
    Dim TBVOU As Boolean

    Private Sub BtnComp_Click(ByVal sender As Object, ByVal e As EventArgs)
        If (sender.TAG <> objUser.CompanyLoggedInto.CompCode AndAlso (clsMessage.showQuestion("Are you sure to change the company? ", modMain.objUser.CompanyLoggedInto.CompName, True) = DialogResult.Yes)) Then
            modMain.objUser.CompanyLoggedInto.CompCode = sender.TAG
            modMain.objUser.CompanyLoggedInto.CompName = sender.Text.ToString.Split(New Char() {"-"c})(1)
            Cursor = Cursors.WaitCursor

            Me.SuspendLayout()
            Me.RibbonControl1.Expanded = True
            openTabs.Clear()
            Me.RibbonControl1.Items.Clear()
            For ctr As Integer = 2 To Me.TabControl1.Tabs.Count - 1
                Me.TabControl1.Tabs.RemoveAt(2)
            Next
            Me.LoadMenus()
            Parallel.Invoke(Sub() Load_DefaultTabs())

            Me.SetCompany()

            Cursor = Cursors.Default
            Me.ResumeLayout()
        End If
    End Sub

    Public Sub LoadCacheMenus(ByRef dt As DataTable)
        Try

            strSql = "SELECT MENU_ID,MENU_PARENT_ID,LEVEL,MENU_ACTION_TYPE " &
                     ",MENU_ACTION,MENU_SCR_NAME,MENU_DISP_SEQ_NO,NVL(MENU_BIG_YN,'N') MENU_BIG_YN,MENU_ICO MENU_IMAGE,nvl(MENU_OTHERS_YN,'N') MENU_OTHERS_YN ,MENU_PARAMETER_7,MENU_PARAMETER_5  " &
                    " FROM ADM_MENU where MENU_ID IN( SELECT DISTINCT MENU_ID FROM ADM_MENU WHERE MENU_ACTION_TYPE NOT IN ('R','N')   " &
                     "CONNECT BY PRIOR MENU_PARENT_ID=MENU_ID " &
                     "START WITH MENU_ID IN(SELECT GM_MENU_ID " &
                    " FROM ADM_GROUP_MENU, ADM_GROUP_MENU_COMP " &
                     "WHERE GM_GROUP_ID = GMC_GROUP_ID AND GM_MENU_ID = GMC_MENU_ID AND GMC_COMP_CODE=:P1 AND GM_GROUP_ID=:P2) ) AND menu_action_type NOT IN ('N','R') " &
                     "CONNECT BY PRIOR MENU_ID = MENU_PARENT_ID " &
                    " START WITH  MENU_PARENT_ID ='*' ORDER SIBLINGS BY MENU_DISP_SEQ_NO,MENU_big_yn desc "

            '

            Dim P1 As New OracleParameter("COMP_CODE", objUser.CompanyLoggedInto.CompCode)
            P1.Direction = ParameterDirection.Input

            Dim P2 As New OracleParameter("GRP_ID", objUser.GroupId)
            P2.Direction = ParameterDirection.Input
            Dim oraComm As New OracleCommand(strSql, oraCon)
            oraComm.Parameters.Add(P1)
            oraComm.Parameters.Add(P2)

            Dim RD As OracleDataReader = oraComm.ExecuteReader()

            dt.Load(RD)

            WriteIsoStorage("TMPSHEMA", dt, True)
            WriteIsoStorage(clsData.readConfigFile("DBMACHINE").Replace(".", "") & clsData.readConfigFile("DBSERVICENAME") & objUser.UserId & objUser.CompanyLoggedInto.CompCode, dt, False)

            RD.Close()
            RD.Dispose()
        Catch ex As Exception

        End Try
    End Sub

    Private Sub LoadMenus()
        Try

            Dim dtMenus As New DataTable

            readIsoStorage("TMPSHEMA", dtMenus, True)
            readIsoStorage(clsData.readConfigFile("DBMACHINE").Replace(".", "") & clsData.readConfigFile("DBSERVICENAME") & objUser.UserId & objUser.CompanyLoggedInto.CompCode, dtMenus, False)

            If dtMenus.Rows.Count = 0 Then
                LoadCacheMenus(dtMenus)
            End If
            Me.SuspendLayout()

            For Each drowMenu As DataRow In dtMenus.Rows

                If drowMenu("MENU_PARENT_ID") = "*" Then
                    '''''''''''''''''''''''''''''''''''''''''
                    If Not drowMenu("MENU_PARAMETER_7") Is System.DBNull.Value Then
                        If Not drowMenu("MENU_PARAMETER_7") Is Nothing Then
                            If (CType(drowMenu("MENU_PARAMETER_7"), String) <> "") Then

                                Dim str As String = "SELECT     MENU_ID, MENU_SCR_NAME, MENU_ACTION_TYPE, "
                                str += "MENU_ACTION, MENU_PARENT_ID, MENU_DISP_SEQ_NO, "
                                str += "MENU_HELP_TEXT_1, MENU_HELP_TEXT_2, MENU_PARAMETER_1, "
                                str += "MENU_PARAMETER_2, MENU_PARAMETER_3, MENU_PARAMETER_4, "
                                str += "MENU_PARAMETER_5, MENU_PARAMETER_6, MENU_PARAMETER_7, "
                                str += "MENU_PARAMETER_8, MENU_PARAMETER_9, MENU_PARAMETER_10, "
                                str += "MENU_CR_UID, MENU_CR_DT, MENU_UPD_UID, "
                                str += "MENU_UPD_DT FROM ADM_MENU Where MENU_ID = '" & CType(drowMenu("MENU_PARAMETER_7"), String) & "'"
                                Dim dt As New DataTable
                                dt = OBRNMAIN.clsData.getInfoAsDataTable(oraCon, str)
                                If Not dt Is DBNull.Value Then
                                    If Not dt Is Nothing Then
                                        If dt.Rows.Count > 0 Then
                                            'btnmnu.ResumeLayout()
                                            m_Menu = UserBase.GetMenuObject(CType(dt.Rows(0).Item(0), String))
                                            ' CallAnAssembly(dt.Rows(0).Item("menu_action").ToString)
                                            ' btnmnu.SuspendLayout()

                                        End If
                                    End If
                                End If
                            End If
                        End If
                    End If
                    ''''''''''''''''''''''''''''''''''''''''''
                    'Add Tab
                    Dim rbnTab As New DevComponents.DotNetBar.RibbonTabItem
                    rbnTab.Name = drowMenu("MENU_ID").ToString
                    rbnTab.Text = drowMenu("MENU_SCR_NAME").ToString
                    Me.RibbonControl1.Items.Add(rbnTab)


                    'Add Panel
                    Dim rbnPnl As New DevComponents.DotNetBar.RibbonPanel
                    rbnPnl.Dock = System.Windows.Forms.DockStyle.Fill
                    rbnPnl.AutoSize = True
                    Me.RibbonControl1.Controls.Add(rbnPnl)

                    rbnTab.Panel = rbnPnl


                ElseIf drowMenu("MENU_ACTION_TYPE") = "M" And drowMenu("LEVEL") = "2" Then
                    'AddRibbonBar

                    AddRibbonBar(drowMenu("MENU_ID").ToString, drowMenu("MENU_SCR_NAME").ToString, drowMenu("MENU_PARENT_ID").ToString)
                    tabad = True

                    '''''''''''sANIYA
                ElseIf drowMenu("MENU_ACTION_TYPE") = "M" And drowMenu("LEVEL") = "3" Then
                    Dim strParent As String = ""
                    Dim strGrandParent As String = ""
                    tabad = False
                    strParent = drowMenu("MENU_PARENT_ID").ToString
                    If Not dtMenus.Select("MENU_ID='" & strParent & "'") Is Nothing Then
                        If dtMenus.Select("MENU_ID='" & strParent & "'").Length = 1 Then strGrandParent = dtMenus.Select("MENU_ID='" & strParent & "'")(0)("MENU_PARENT_ID")
                    End If
                    If strParent <> "" And strGrandParent <> "" Then
                        Dim btnMenu As New ButtonItem
                        btnMenu.Name = drowMenu("MENU_ID").ToString
                        btnMenu.Text = drowMenu("MENU_SCR_NAME").ToString
                        btnMenu.Enabled = True
                        btnMenu.Shape = RoundRectangleShapeDescriptor.RoundCorner3
                        AddHandler btnMenu.Click, AddressOf ButtonItem_Click
                        btnMenu.Tag = drowMenu("MENU_ACTION").ToString
                        If Me.RibbonControl1.Items.Contains(strGrandParent) Then
                            If CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls.ContainsKey(strParent) Then
                                If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Contains("btnOth" & strParent) Then
                                    CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems("btnOth" & strParent).SubItems.Add(btnMenu)
                                Else
                                    If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Contains("vtCtrl" & strParent) = False Then
                                        Dim itemcont As New ItemContainer
                                        itemcont.Name = "vtCtrl" & strParent
                                        itemcont.LayoutOrientation = eOrientation.Vertical
                                        itemcont.AccessibleRole = System.Windows.Forms.AccessibleRole.Grouping
                                        itemcont.ResizeItemsToFit = True
                                        CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Add(itemcont)
                                    End If
                                    Dim btn As New ButtonItem
                                    btn.Name = "btnOth" & strParent
                                    btn.Text = "Others"
                                    btn.Enabled = True
                                    CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Add(btn)
                                    CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems("btnOth" & strParent).SubItems.Add(btnMenu)
                                End If
                            End If
                        End If
                    End If

                ElseIf drowMenu("MENU_ACTION_TYPE") = "C" Then 'Or drowMenu("MENU_ACTION_TYPE") = "R" Then
                    'Addmenu
                    If Not IsDBNull(drowMenu("MENU_PARAMETER_5")) Then
                        If drowMenu("MENU_PARAMETER_5") = "DEFAULT" Then
                            defaultTabs.Add(drowMenu("MENU_ID"), drowMenu)
                            GoTo MOVETOOTHER
                        End If
                    End If

                    Dim strParent As String = ""
                    Dim strGrandParent As String = ""
                    tabad = False
                    If drowMenu("LEVEL") = 3 Then
                        'Menu has 2 parent nodes
                        strParent = drowMenu("MENU_PARENT_ID").ToString
                        If Not dtMenus.Select("MENU_ID='" & strParent & "'") Is Nothing Then
                            If dtMenus.Select("MENU_ID='" & strParent & "'").Length = 1 Then strGrandParent = dtMenus.Select("MENU_ID='" & strParent & "'")(0)("MENU_PARENT_ID")
                        End If

                    ElseIf drowMenu("LEVEL") > 3 Then
                        'Menu has more than 2 parent nodes
                        'Find the first and second parent nodes
                        strParent = drowMenu("MENU_ID").ToString
                        While dtMenus.Select("MENU_ID='" & strParent & "'")(0)("LEVEL") > 2
                            strParent = dtMenus.Select("MENU_ID='" & strParent & "'")(0)("MENU_PARENT_ID").ToString
                        End While
                        strGrandParent = dtMenus.Select("MENU_ID='" & strParent & "'")(0)("MENU_PARENT_ID")
                    ElseIf drowMenu("LEVEL") < 3 Then
                        'Menu has less than 1 parent node
                        'Add the menu to a new ribbon bar named OTHERS.

                        strParent = drowMenu("MENU_ID").ToString
                        strGrandParent = dtMenus.Select("MENU_ID='" & strParent & "'")(0)("MENU_PARENT_ID")

                        If Not CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls.ContainsKey(strGrandParent & "~~OTH") Then
                            AddRibbonBar(strGrandParent & "~~OTH", "Others", strGrandParent)
                        End If
                        strParent = strGrandParent & "~~OTH"
                    End If
                    'Grand parent = ribbon tab
                    'Parent = ribbon bar
                    If strParent <> "" And strGrandParent <> "" Then
                        If Me.RibbonControl1.Items.Contains(strGrandParent) Then
                            If CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls.ContainsKey(strParent) Then

                                Dim btnMenu As New ButtonItem
                                btnMenu.Name = drowMenu("MENU_ID").ToString
                                btnMenu.Text = drowMenu("MENU_SCR_NAME").ToString
                                btnMenu.Enabled = True
                                btnMenu.Shape = RoundRectangleShapeDescriptor.RoundCorner3
                                AddHandler btnMenu.Click, AddressOf ButtonItem_Click
                                btnMenu.Tag = drowMenu("MENU_ACTION").ToString
                                If drowMenu("MENU_BIG_YN") = "Y" Then
                                    ''Show big button with image in a vertical container
                                    Dim itemcont As New ItemContainer
                                    itemcont.LayoutOrientation = eOrientation.Vertical
                                    'Add vertical container to the ribboon bar
                                    CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Add(itemcont)
                                    itemcont.SubItems.Add(btnMenu)
                                    'Add image
                                    If Not IsDBNull(drowMenu("MENU_IMAGE")) Then
                                        btnMenu.ButtonStyle = DevComponents.DotNetBar.eButtonStyle.ImageAndText
                                        Try
                                            btnMenu.Image = Image.FromStream(New IO.MemoryStream(CType(drowMenu("MENU_IMAGE"), Byte())))
                                            btnMenu.ImageFixedSize = New System.Drawing.Size(40, 40)
                                            btnMenu.ImagePosition = DevComponents.DotNetBar.eImagePosition.Top
                                        Catch ex As Exception

                                        End Try
                                        btnMenu.PopupType = DevComponents.DotNetBar.ePopupType.ToolBar
                                        btnMenu.Shape = New DevComponents.DotNetBar.RoundRectangleShapeDescriptor(2)
                                        btnMenu.ImagePaddingVertical = 15
                                    End If
                                Else
                                    'Add vertical container,Gallery container,vertical container,horizontal container and button respectively.
                                    ''''sAN
                                    If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Contains("vtCtrl" & strParent) = True Then
                                        If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Count > 2 Then

                                            If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Contains("btnOth" & strParent) Then
                                                CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems("btnOth" & strParent).SubItems.Add(btnMenu)
                                            Else
                                                If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Contains("vtCtrl" & strParent) = False Then
                                                    Dim itemcont As New ItemContainer
                                                    itemcont.Name = "vtCtrl" & strParent
                                                    itemcont.LayoutOrientation = eOrientation.Vertical
                                                    itemcont.AccessibleRole = System.Windows.Forms.AccessibleRole.Grouping
                                                    itemcont.ResizeItemsToFit = True
                                                    CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Add(itemcont)
                                                End If
                                                Dim btn As New ButtonItem
                                                btn.Name = "btnOth" & strParent
                                                btn.Text = "Others"
                                                btn.Enabled = True
                                                CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Add(btn)
                                                CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems("btnOth" & strParent).SubItems.Add(btnMenu)
                                            End If
                                        Else
                                            If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Contains("vtCtrl" & strParent) = False Then
                                                Dim itemcont As New ItemContainer
                                                itemcont.Name = "vtCtrl" & strParent
                                                itemcont.LayoutOrientation = eOrientation.Vertical
                                                itemcont.AccessibleRole = System.Windows.Forms.AccessibleRole.Grouping
                                                itemcont.ResizeItemsToFit = True
                                                CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Add(itemcont)
                                            End If

                                            CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Add(btnMenu)

                                        End If
                                    Else
                                        If CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Contains("vtCtrl" & strParent) = False Then
                                            Dim itemcont As New ItemContainer
                                            itemcont.Name = "vtCtrl" & strParent
                                            itemcont.LayoutOrientation = eOrientation.Vertical
                                            itemcont.AccessibleRole = System.Windows.Forms.AccessibleRole.Grouping
                                            itemcont.ResizeItemsToFit = True
                                            CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items.Add(itemcont)
                                        End If

                                        CType(CType(Me.RibbonControl1.Items(strGrandParent), RibbonTabItem).Panel.Controls(strParent), RibbonBar).Items("vtCtrl" & strParent).SubItems.Add(btnMenu)
                                    End If
                                    '''''sAN

                                End If
                            Else
                                ' MsgBox(drowMenu("MENU_ID").ToString)
                            End If

                        Else
                            ' MsgBox(drowMenu("MENU_ID").ToString)
                        End If
                    End If
                End If
                If Not IsDBNull(drowMenu("MENU_PARAMETER_5")) Then
                    If drowMenu("MENU_PARAMETER_5") = "NORMAL" Then
                        tabactive = True
                        If drowMenu("MENU_SCR_NAME") = "Document Printing" Then
                            TBDOC = True
                        ElseIf drowMenu("MENU_SCR_NAME") = "Voucher Printing" Then
                            TBVOU = True
                        End If
                    End If
                End If
MOVETOOTHER:
            Next





LABEL1:
            For Each item As BaseItem In RibbonControl1.Items
                Dim ribbonTab As RibbonTabItem = TryCast(item, RibbonTabItem)
                If ribbonTab IsNot Nothing Then
                    Dim panel As RibbonPanel = ribbonTab.Panel
                    If ribbonTab.Panel.Controls.Count = 0 Then
                        ribbonTab.Visible = False
                    Else
                        Dim I As Integer = ribbonTab.Panel.Controls.Count

                        For Each panelControl As Control In panel.Controls

                            Dim ribbonBar As RibbonBar = TryCast(panelControl, RibbonBar)
                            If ribbonBar IsNot Nothing Then
                                ' At this point you can simply disable each RibbonBar and that will disable all items on it
                                'ribbonBar.Enabled = false
                                If ribbonBar.Items.Count = 0 Then
                                    ribbonTab.Panel.Controls.Remove(ribbonBar)
                                    ribbonTab.Refresh()
                                    If ribbonTab.Panel.Controls.Count = 0 Then
                                        ribbonTab.Visible = False
                                    End If

                                End If

                            End If
                            I = I - 1
                        Next
                        If I > 0 Then GoTo LABEL1
                    End If

                End If
            Next
            Me.RibbonControl1.Refresh()



            Me.ResumeLayout()
            Me.RibbonControl1.CloseRibbonMenu()
            Me.RibbonControl1.Expanded = False
        Catch ex As Exception
            Throw ex
        Finally

            RibbonControl1.Items(0).RaiseClick()

        End Try

    End Sub


    Dim ctr As Integer

    Private Sub AddRibbonBar(ByVal strMenuId As String, ByVal strScreenName As String, ByVal strParent As String)
        If tabad = False Then
            ctr += 150
        End If
        Dim rbnBar As New RibbonBar
        rbnBar.Name = strMenuId
        rbnBar.Text = strScreenName
        rbnBar.Dock = System.Windows.Forms.DockStyle.Right
        rbnBar.AutoOverflowEnabled = True
        'rbnBar.SendToBack()
        rbnBar.Visible = True
        rbnBar.Left = 1 + ctr
        'Add ribbon bar to the ribbon panel in parent ribbon tab

        CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Controls.Add(rbnBar)
        rbnBar.Select()
        ''CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Controls.SetChildIndex(rbnBar, CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Controls.Count - 1)
        CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Refresh()
    End Sub

    Private Sub DelRibbonBar(ByVal strMenuId As String, ByVal strScreenName As String, ByVal strParent As String)
        'ctr -= 150
        Dim rbnBar As New RibbonBar
        rbnBar.Name = strMenuId
        rbnBar.Text = strScreenName
        rbnBar.Dock = System.Windows.Forms.DockStyle.Right
        rbnBar.AutoOverflowEnabled = True
        'rbnBar.SendToBack()
        rbnBar.Visible = True
        'rbnBar.Left = 1 + ctr
        'Add ribbon bar to the ribbon panel in parent ribbon tab
        CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Controls.Remove(rbnBar)
        'CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Controls.SetChildIndex(rbnBar, CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Controls.Count - 1)
        CType(Me.RibbonControl1.Items(strParent), RibbonTabItem).Panel.Refresh()
    End Sub

    Private Sub Button1_Click(ByVal sender As System.Object, ByVal e As System.EventArgs)
        For Each rb As RibbonPanel In Me.RibbonControl1.Controls
            For Each tb As RibbonTabItem In rb.Controls
                For Each rbBar As RibbonBar In tb.SubItems
                    If rbBar.Controls.Count = 0 Then
                        rbBar.Visible = False
                    End If
                Next
            Next
        Next
    End Sub

    Public Shared Sub CallAssembly(FRMNAME As String, args() As Object)
        callLocalfunc(FRMNAME, args)
    End Sub

    Private Shared Sub callLocalfunc(frmname As String, args() As Object)
        Dim currAsmPath As String = Path.GetDirectoryName([Assembly].GetEntryAssembly.Location)
        Dim m_strAssemblyPath As String
        Dim m_strAssemblyName As String = ""
        Dim tmp_filename As String = ""

        ' extract the exe name from the menu action string
        Try
            m_strAssemblyName = frmname.Substring(0, frmname.IndexOf(".")) & ".siv"
            tmp_filename = frmname.Substring(0, frmname.IndexOf(".")) & ".exe"
            ' m_strAssemblyName = FRMNAME.Substring(0, FRMNAME.IndexOf(".")) & ".exe"
        Catch ex As Exception
            m_strAssemblyName = frmname
            tmp_filename = frmname
        End Try
        If dbprpath <> "" Then m_strAssemblyPath = Path.Combine(currAsmPath, dbprpath & "\") Else m_strAssemblyPath = currAsmPath
        m_strAssemblyPath = Path.Combine(m_strAssemblyPath, m_strAssemblyName)

        If Not File.Exists(m_strAssemblyPath) Then

            'Start the encryption.
            cErpMenu.EncryptOrDecryptFile(tmp_filename, m_strAssemblyPath,
                                 bytKey, bytIV, clsErpMenu.CryptoAction.ActionEncrypt)
            File.Delete(tmp_filename)
        End If

        If Not File.Exists(m_strAssemblyPath) Then

            clsMessage.showMessage(New Exception("Module file is missing..Please contact administrator"), modMain.objUser.CompanyLoggedInto.CompName)

            Exit Sub
        End If

        Dim TMPFLE As String = Path.GetTempFileName
        Dim fileBytes As Byte() = cErpMenu.DecryptFile(m_strAssemblyPath, bytKey, bytIV, clsErpMenu.CryptoAction.ActionDecrypt)
        Using file__1 As Stream = File.OpenWrite(TMPFLE)
            file__1.Write(fileBytes, 0, fileBytes.Length)
        End Using
        Dim SampleAssembly As Assembly = Assembly.LoadFrom(TMPFLE)

        Dim f1 As Form

        f1 = CType(Activator.CreateInstance(SampleAssembly.GetType(frmname), args), Form)

        f1.WindowState = FormWindowState.Normal
        f1.StartPosition = FormStartPosition.CenterScreen

        f1.Cursor = Cursors.Default
        f1.ShowDialog()
        f1.Dispose()

    End Sub

    Private Sub LoadWebMenu(_selectedMenu As ERPCommon.User.Menu)
        Try
            Dim F1 As Form
            Dim currAsmPath As String = Path.GetDirectoryName([Assembly].GetEntryAssembly.Location)
            Dim m_strAssemblyPath As String
            Dim m_strAssemblyName As String = ""
            m_strAssemblyName = "ERPWebBrowser.exe"

            If dbprpath <> "" Then m_strAssemblyPath = Path.Combine(currAsmPath, dbprpath & "\") Else m_strAssemblyPath = currAsmPath
            m_strAssemblyPath = Path.Combine(m_strAssemblyPath, m_strAssemblyName)
            If File.Exists(m_strAssemblyPath) Then
                Dim SampleAssembly As [Assembly]
                SampleAssembly = [Assembly].LoadFrom(m_strAssemblyPath)
                Dim args(2) As Object
                args(0) = oraCon
                args(1) = objUser
                args(2) = _selectedMenu

                F1 = CType(Activator.CreateInstance(SampleAssembly.GetType("ERPWebBrowser.frmBrowser"), args), Form)
                F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None

                F1.WindowState = FormWindowState.Normal
                Me.Cursor = Cursors.Default

                F1.TopLevel = False
                F1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
                F1.Dock = DockStyle.Fill

                Dim tb As New DevComponents.DotNetBar.TabItem
                tb.Text = _selectedMenu.MenuScreenName
                Dim attTbPanel As New mySuperTabControlPanel
                tb.AttachedControl = attTbPanel
                attTbPanel.Dock = DockStyle.Fill
                'attTbPanel.CanvasColor = Color.Aquamarine
                attTbPanel.Visible = True
                Me.TabControl1.Tabs.Add(tb)
                tb.Tag = _selectedMenu.MenuId
                openTabs.Add(_selectedMenu.MenuId, tb)

                F1.TopLevel = False
                F1.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Inherit
                F1.KeyPreview = True
                ' f1.FormBorderStyle = Form.ActiveForm.FormBorderStyle.None
                F1.WindowState = FormWindowState.Maximized
                F1.Visible = True

                '
                F1.Dock = DockStyle.Fill
                attTbPanel.Controls.Add(F1)
                '''''''''''''''''''
                attTbPanel.Dock = DockStyle.Fill
                Me.TabControl1.SelectedTab = tb
                F1.Show()
                F1.Select()
                F1.Focus()

            End If

        Catch ex As Exception
            MsgBox(ex.ToString)
        End Try
    End Sub

    Private Sub ButtonItem_Click(ByVal sender As System.Object, ByVal e As System.EventArgs)
        Try
            Dim BTITEM As ButtonItem = CType(sender, ButtonItem)
            Dim FRMNAME As String = BTITEM.Tag
            'm_Menu = CType(CType(sender, TreeView).SelectedNode.Tag, User.Menu)
            'm_Menu = CType(CType(sender, ButtonItem).Tag, User.Menu)
            m_Menu = UserBase.GetMenuObject(CType(BTITEM.Name, String))

            If openTabs.ContainsKey(m_Menu.MenuId) Then
                Me.TabControl1.SelectedTab = openTabs(m_Menu.MenuId)
                Me.TabControl1.SelectedTab.AttachedControl.Controls(0).Focus()
                Me.TabControl1.SelectedTab.AttachedControl.Controls(0).Select()
                Exit Sub
            End If
            If m_Menu.MenuAction = "WEB" Then
                LoadWebMenu(m_Menu)
                Exit Sub
            End If

            Dim f1 As Form
            Me.Cursor = Cursors.WaitCursor
            'get the executing location
            Dim currAsmPath As String = Path.GetDirectoryName([Assembly].GetEntryAssembly.Location)
            Dim m_strAssemblyPath As String
            Dim m_strAssemblyName As String = ""
            Dim tmp_filename As String = ""

            ' extract the exe name from the menu action string
            Try
                m_strAssemblyName = FRMNAME.Substring(0, FRMNAME.IndexOf(".")) & ".siv"
                tmp_filename = FRMNAME.Substring(0, FRMNAME.IndexOf(".")) & ".exe"
                ' m_strAssemblyName = FRMNAME.Substring(0, FRMNAME.IndexOf(".")) & ".exe"
            Catch ex As Exception
                m_strAssemblyName = FRMNAME
                tmp_filename = FRMNAME
            End Try
            If dbprpath <> "" Then m_strAssemblyPath = Path.Combine(currAsmPath, dbprpath & "\") Else m_strAssemblyPath = currAsmPath
            m_strAssemblyPath = Path.Combine(m_strAssemblyPath, m_strAssemblyName)

            If Not File.Exists(m_strAssemblyPath) Then

                'Start the encryption.
                cErpMenu.EncryptOrDecryptFile(tmp_filename, m_strAssemblyPath,
                                     bytKey, bytIV, clsErpMenu.CryptoAction.ActionEncrypt)
                File.Delete(tmp_filename)
            End If

            If Not File.Exists(m_strAssemblyPath) Then

                clsMessage.showMessage(New Exception("Module file is missing..Please contact administrator"), modMain.objUser.CompanyLoggedInto.CompName)
                Me.Cursor = Cursors.Default
                Exit Sub
            End If
            Dim blnwrongVersion As Boolean = False


            Dim TMPFLE As String = Path.GetTempFileName
            Dim fileBytes As Byte() = cErpMenu.DecryptFile(m_strAssemblyPath, bytKey, bytIV, clsErpMenu.CryptoAction.ActionDecrypt)
            Using file__1 As Stream = File.OpenWrite(TMPFLE)
                file__1.Write(fileBytes, 0, fileBytes.Length)
            End Using
            Dim SampleAssembly As Assembly = Assembly.LoadFile(TMPFLE)
            FRMNAME = FRMNAME.Substring((FRMNAME.LastIndexOf(".") + 1), ((FRMNAME.Length - FRMNAME.LastIndexOf(".")) - 1))

            ' ''''''''''''''''''
            Dim paramCountThree As Boolean
            Dim paramCountFOUR As Boolean
            Dim paramCountTWO As Boolean
            'check for the constructor parameter count
            For Each constr As ConstructorInfo In SampleAssembly.GetType(m_Menu.MenuAction.Substring(m_Menu.MenuAction.IndexOf("\") + 1)).GetConstructors()
                If FROMFM Then
                    '       FAV   REPORT CENTER
                    If constr.GetParameters.Length = 4 Then
                        paramCountFOUR = True
                        Exit For
                    End If
                Else
                    If constr.GetParameters.Length = 3 Then
                        paramCountThree = True
                        Exit For
                    End If
                End If
            Next
            paramCountTWO = True
            If paramCountThree Then
                '  if three params we will open it with supplying connection object
                ' user object and menu object
                Dim args(2) As Object
                args(0) = oraCon
                args(1) = objUser
                args(2) = m_Menu
                'create forms new instance to a form variable
                f1 = CType(Activator.CreateInstance(SampleAssembly.GetType(m_Menu.MenuAction), args), Form)

            ElseIf paramCountFOUR Then

                Dim args(3) As Object
                args(0) = oraCon
                args(1) = objUser
                args(2) = m_Menu

                'args(3) = mmid
                'create forms new instance to a form variable
                f1 = CType(Activator.CreateInstance(SampleAssembly.GetType(FRMNAME), args), Form)
            ElseIf paramCountTWO Then
                Dim args(1) As Object
                args(0) = objUser
                args(1) = m_Menu
                f1 = CType(Activator.CreateInstance(SampleAssembly.GetType(m_Menu.MenuAction.Substring(m_Menu.MenuAction.IndexOf("\") + 1)), args), Form)
            Else

                'no constructor with three params so open it without params
                'create forms new instance to a form variable
                f1 = CType(Activator.CreateInstance(SampleAssembly.GetType(FRMNAME)), Form)
            End If
            ''''''''''''
            '''
           ' Dim ConFrm As New ModernForm

            Dim newTb As New NEWTAB

            AddHandler f1.FormClosed, New FormClosedEventHandler(AddressOf Me.f_FormClosed)

            If m_Menu.MenuParameter5 = "NORMAL" Then
                tabactive = True
                f1.WindowState = FormWindowState.Normal
                f1.StartPosition = FormStartPosition.CenterScreen
                Me.Cursor = Cursors.Default
                f1.ShowDialog()
                Exit Sub
            Else
                f1.FormBorderStyle = System.Windows.Forms.FormBorderStyle.None
            End If

            f1.WindowState = FormWindowState.Normal
            Me.Cursor = Cursors.Default

            Dim tb As New mySuperTabItem
            tb.Text = BTITEM.Text
            Dim attTbPanel As New mySuperTabControlPanel
            tb.AttachedControl = attTbPanel
            attTbPanel.Dock = DockStyle.Fill
            'attTbPanel.CanvasColor = Color.Aquamarine
            attTbPanel.Visible = True
            Me.TabControl1.Tabs.Add(tb)

            newTb.TBID = m_Menu.MenuId

            tb.Tag = newTb
            openTabs.Add(m_Menu.MenuId, tb)
            f1.TopLevel = False
            f1.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Inherit
            f1.KeyPreview = True
            Me.RibbonControl1.Expanded = False
            f1.FormBorderStyle = FormBorderStyle.None
            f1.WindowState = FormWindowState.Maximized
            f1.Visible = True


            f1.Dock = DockStyle.Fill
            f1.KeyPreview = True
            Me.RibbonControl1.Expanded = False
            f1.FormBorderStyle = FormBorderStyle.None
            f1.WindowState = FormWindowState.Maximized
            f1.Visible = True
            f1.MaximizeBox = False
            f1.MinimizeBox = False
            f1.ControlBox = False

            f1.Text = BTITEM.Text
            AddHandler f1.FormClosed, New FormClosedEventHandler(AddressOf Me.f_FormClosed)
            f1.TopLevel = False
            f1.Visible = False
            f1.Visible = True
            f1.Dock = DockStyle.Fill
            attTbPanel.Controls.Add(f1)
            'ConFrm.Controls.Add(f1)
            '''''''''''''''''''
            attTbPanel.Dock = DockStyle.Fill
            Me.TabControl1.SelectedTab = tb
            f1.Select()
            f1.Focus()
            Me.RibbonControl1.Expanded = False
            Me.RibbonControl1.Expanded = False
            Me.RibbonControl1.CloseRibbonMenu()

            ' StyleManager1.ManagerColorTint = ColorTranslator.FromHtml(modMain.COLCODE)
            '  Me.StyleManager1.ManagerStyle = If((modMain.objUser.CompanyLoggedInto.CompCode <> "001"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "002"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "003"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "004"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "005"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "006"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "007"), If((modMain.objUser.CompanyLoggedInto.CompCode <> "008"), eStyle.VisualStudio2010Blue, eStyle.Office2007Black), eStyle.Office2010Blue), eStyle.Windows7Blue), eStyle.Office2007VistaGlass), eStyle.Office2007Blue), eStyle.Office2010Silver), eStyle.VisualStudio2010Blue), eStyle.Office2010Black)


        Catch ex As Exception
            OBRNMAIN.clsMessage.showMessage(ex, "Menu Load")
            OBRNMAIN.clsMessage.showMessage(ex.InnerException, "Menu Load")
        End Try
    End Sub




    Private Sub f_FormClosed(ByVal sender As Object, ByVal e As FormClosedEventArgs)
        Try
            If Me.TabControl1.Tabs.Count = 1 Then Return
            Me.TabControl1.Tabs.Remove(Me.TabControl1.SelectedTab)
            If Not openTabs.Item(CType(Me.TabControl1.SelectedTab.Tag, NEWTAB).TBID) Is Nothing Then openTabs.Remove(CType(Me.TabControl1.SelectedTab.Tag, NEWTAB).TBID)
        Catch ex As Exception
        Finally
            GC.Collect()
            GC.WaitForPendingFinalizers()
            GC.Collect()
        End Try
    End Sub

    Private Sub f1_FormClosing(ByVal sender As Object, ByVal e As FormClosingEventArgs) Handles Me.FormClosing
        If (clsMessage.showQuestion("Do you want to Exit?", modMain.objUser.CompanyLoggedInto.CompName, False) <> DialogResult.Yes) Then
            e.Cancel = True
        End If
    End Sub

    Private Sub btnExit_Click(ByVal sender As System.Object, ByVal e As System.EventArgs) Handles btnExit.Click
        Me.Close()
    End Sub

    Private Sub btnPasswrd_Click(ByVal sender As System.Object, ByVal e As System.EventArgs) Handles btnPasswrd.Click
        Dim frx As New frmResetPassword
        frx.ShowDialog()
    End Sub

    Public Sub New()

        ' This call is required by the designer.
        InitializeComponent()

        ' Add any initialization after the InitializeComponent() call.

    End Sub

    Private Sub TabControl1_ControlRemoved(sender As Object, e As ControlEventArgs) Handles TabControl1.ControlRemoved
        Try
            Me.TabControl1.SelectedTab.AttachedControl.Controls(0).Dispose()
            If Not openTabs.Item(CType(Me.TabControl1.SelectedTab.Tag, NEWTAB).TBID) Is Nothing Then openTabs.Remove(CType(Me.TabControl1.SelectedTab.Tag, NEWTAB).TBID)
        Catch ex As Exception

        End Try

    End Sub

    Private Sub TabControl1_SelectedTabChanged(sender As Object, e As TabStripTabChangedEventArgs) Handles TabControl1.SelectedTabChanged
        Try
            Me.TabControl1.SelectedTab.AttachedControl.Controls(0).Focus()
        Catch ex As Exception

        End Try
    End Sub


    Private Sub Reconnect_Click(sender As Object, e As EventArgs) Handles Reconnect.Click
        On Error Resume Next
        If My.Computer.Network.IsAvailable Then
            If oraCon.State <> ConnectionState.Open Then
                oraCon.Dispose()
                Dim dUserID = OBRNMAIN.clsData.readConfigFile("USERID")
                Dim dbPort As String = OBRNMAIN.clsData.readConfigFile("DBPORT")
                Dim dbMachine As String = OBRNMAIN.clsData.readConfigFile("DBMACHINE")
                Dim dbServicename As String = OBRNMAIN.clsData.readConfigFile("DBSERVICENAME")
                Dim dPassword = EnCrypt(OBRNMAIN.clsData.readConfigFile("PASSWORD"))
                oraCon = New OracleConnection()
                Dim strcon = "User Id=" & EnCrypt(dUserID) & "Password=" & dPassword & "" &
                                             "Data Source=(DESCRIPTION = (ADDRESS_LIST = (ADDRESS = (PROTOCOL = TCP)" &
                                             "(HOST = " & dbMachine & ")(PORT = " & dbPort & ")) )(CONNECT_DATA = (SERVER = DEDICATED)" &
                                              "(SERVICE_NAME = " & dbServicename & ")))"
                oraCon.Open()
            End If
        Else
            clsMessage.showMessage(New Exception("Network not available.Please check network settings.."))
        End If
    End Sub

    Dim _file As String
    Private Sub mnuPrint_Click(sender As Object, e As EventArgs) Handles mnuPrint.Click
        Dim graph As Graphics = Nothing
        Try
            Dim bmp As New Bitmap(Screen.PrimaryScreen.Bounds.Width, Screen.PrimaryScreen.Bounds.Height)
            graph = Graphics.FromImage(bmp)
            graph.CopyFromScreen(0, 0, 0, 0, bmp.Size)
            Dim strImg As String = IO.Path.GetRandomFileName()
            bmp.Save(strImg)
            _file = strImg
            AddHandler PrintDocument1.PrintPage, AddressOf Me.PrintDocument1_PrintPage
            Me.PrintPreviewDialog1.Document = Me.PrintDocument1
            Me.PrintPreviewDialog1.Width = Screen.PrimaryScreen.Bounds.Width
            Me.PrintPreviewDialog1.Height = Screen.PrimaryScreen.Bounds.Height
            Me.PrintPreviewDialog1.ShowDialog()
            File.Delete(strImg)

        Catch ex As Exception
        End Try
    End Sub

    Private Sub PrintDocument1_PrintPage(sender As Object, e As Printing.PrintPageEventArgs)

        Dim pagewidth As Single
        pagewidth = PrintDocument1.DefaultPageSettings.PrintableArea.Width
        Dim pageHeight As Single
        pageHeight = PrintDocument1.DefaultPageSettings.PrintableArea.Height

        'paint the image to the printpreview control and scale to fit.
        Dim drawImg As New Bitmap(_file)
        Dim mgHeight As Single = drawImg.Height
        Dim mgWidth As Single = drawImg.Width
        'This part is for the scaling , gets the input size and the output
        'size for image to scale to automaticly
        Dim sourceRectangle As New Rectangle(0, 0, mgWidth, mgHeight)
        Dim destRetangle1 As New Rectangle(40, 350, pagewidth - 75, 600)
        e.Graphics.DrawImage(drawImg, destRetangle1, sourceRectangle, GraphicsUnit.Pixel)

        'get the image size and paint the text of the sizes
        'to the print preview control
        'Dim PictureSize As String
        'PictureSize = ("Image Width = " & mgWidth.ToString & _
        '               "   Image Height = " & mgHeight.ToString)
        'e.Graphics.DrawString(PictureSize, Me.Font, Brushes.Blue, 50, 110)
    End Sub

    Private Sub Timer1_Tick(sender As Object, e As EventArgs) Handles Timer1.Tick
        If oraCon.State <> ConnectionState.Open Then
            If Not My.Computer.Network.IsAvailable Then

                frm = New frmNetworkMsg
                Control.CheckForIllegalCrossThreadCalls = False
                frm.ShowDialog()
                frm.Dispose()
            Else
                oraCon.Open()
            End If
        End If

        'For Each frm As Form In Application.OpenForms

        '    If frm.Name <> "frmMain" Then
        '        If frm.Tag <> "YES" Then
        '            frm.Tag = "YES"
        '            frm.SuspendLayout()
        '            setGrid(frm, True)
        '            frm.ResumeLayout()
        '        End If

        '    End If

        'Next

    End Sub

    Private Sub mnuRefreshMenu_Click(sender As Object, e As EventArgs) Handles mnuRefreshMenu.Click, RefreshMenuToolStripMenuItem.Click
        deleteIsoStorage()
        Me.SuspendLayout()
        openTabs.Clear()
        Me.RibbonControl1.Items.Clear()
        For ctr As Integer = 2 To Me.TabControl1.Tabs.Count - 1
            Me.TabControl1.Tabs.RemoveAt(2)
        Next

        Me.LoadMenus()
        Me.SetCompany()

        Load_DefaultTabs()

        Me.ResumeLayout()
    End Sub

    Private Sub ForceExitToolStripMenuItem_Click(sender As Object, e As EventArgs) Handles ForceExitToolStripMenuItem.Click
        If OBRNMAIN.clsMessage.showQuestion("Are you Sure to Forcifully quit any unsaved work will loose!", "Force Quit", False) = System.Windows.Forms.DialogResult.Yes Then
            Application.ExitThread()
        End If
    End Sub

    Private Sub RemoteSupportToolStripMenuItem_Click(sender As Object, e As EventArgs) Handles RemoteSupportToolStripMenuItem.Click
        Try

            Dim p As New Process
            p.StartInfo.Arguments = "https://meet.jit.si/" & objUser.UserId & OBRNMAIN.clsData.readConfigFile("DBSERVICENAME") & EnCrypt(OBRNMAIN.clsData.readConfigFile("USERID")) & " --incognito"
            p.StartInfo.FileName = "chrome.exe"
            p.Start()

        Catch ex As Exception
            MsgBox("Please install chrome and try again")
        End Try

    End Sub

    Private Sub LBL_DoubleClick(sender As Object, e As EventArgs)
        sender.VISIBLE = False
    End Sub

    Private Sub Panel1_MouseDown(sender As Object, e As MouseEventArgs)
        If e.Button = MouseButtons.Right Then
            '  mnuSeamErp.Show(New Point(e.X, Panel1.Top))
        End If
    End Sub
End Class

Public Class mySuperTabControlPanel
    Inherits DevComponents.DotNetBar.TabControlPanel
    Public Sub New()
        Me.DoubleBuffered = True
        SetStyle(ControlStyles.AllPaintingInWmPaint, True)
        SetStyle(ControlStyles.OptimizedDoubleBuffer, True)
        UpdateStyles()
    End Sub
End Class

Public Class mySuperTabControl
    Inherits DevComponents.DotNetBar.TabControl
    Public Sub New()
        Me.DoubleBuffered = True
        SetStyle(ControlStyles.AllPaintingInWmPaint, True)
        SetStyle(ControlStyles.OptimizedDoubleBuffer, True)
        UpdateStyles()
    End Sub
End Class




Public Class mySuperTabItem
    Inherits DevComponents.DotNetBar.TabItem

End Class

Public Class mySuperForm
    Inherits Form
    Public Sub New()
        Me.DoubleBuffered = True
        SetStyle(ControlStyles.AllPaintingInWmPaint, True)
        SetStyle(ControlStyles.OptimizedDoubleBuffer, True)
        UpdateStyles()
        SetBrowserFeatureControl()
    End Sub

    Protected Overloads Sub Form_Closing(ByRef e As FormClosingEventArgs)
        If (clsMessage.showQuestion("Do you want to Exit?", modMain.objUser.CompanyLoggedInto.CompName, False) <> DialogResult.Yes) Then
            e.Cancel = True
        End If
        MyBase.OnFormClosing(e)
    End Sub

    Public Sub SetBrowserFeatureControlKey(feature As String, appName As String, value As UInteger)
        Using key = Registry.CurrentUser.CreateSubKey([String].Concat("Software\Microsoft\Internet Explorer\Main\FeatureControl\", feature), RegistryKeyPermissionCheck.ReadWriteSubTree)
            key.SetValue(appName, DirectCast(value, UInt32), RegistryValueKind.DWord)
        End Using

    End Sub
    Public Sub SetBrowserFeatureControl()
        ' http://msdn.microsoft.com/en-us/library/ee330720(v=vs.85).aspx

        ' FeatureControl settings are per-process
        Dim fileName = System.IO.Path.GetFileName(Process.GetCurrentProcess().MainModule.FileName)

        ' make the control is not running inside Visual Studio Designer
        If [String].Compare(fileName, "devenv.exe", True) = 0 OrElse [String].Compare(fileName, "XDesProc.exe", True) = 0 Then
            Return
        End If

        SetBrowserFeatureControlKey("FEATURE_BROWSER_EMULATION", fileName, GetBrowserEmulationMode())
        ' Webpages containing standards-based !DOCTYPE directives are displayed in IE10 Standards mode.
        SetBrowserFeatureControlKey("FEATURE_AJAX_CONNECTIONEVENTS", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_ENABLE_CLIPCHILDREN_OPTIMIZATION", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_MANAGE_SCRIPT_CIRCULAR_REFS", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_DOMSTORAGE ", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_GPU_RENDERING ", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_IVIEWOBJECTDRAW_DMLT9_WITH_GDI  ", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_DISABLE_LEGACY_COMPRESSION", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_LOCALMACHINE_LOCKDOWN", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_BLOCK_LMZ_OBJECT", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_BLOCK_LMZ_SCRIPT", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_DISABLE_NAVIGATION_SOUNDS", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_SCRIPTURL_MITIGATION", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_SPELLCHECKING", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_STATUS_BAR_THROTTLING", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_TABBED_BROWSING", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_VALIDATE_NAVIGATE_URL", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_WEBOC_DOCUMENT_ZOOM", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_WEBOC_POPUPMANAGEMENT", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_WEBOC_MOVESIZECHILD", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_ADDON_MANAGEMENT", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_WEBSOCKET", fileName, 1)
        SetBrowserFeatureControlKey("FEATURE_WINDOW_RESTRICTIONS ", fileName, 0)
        SetBrowserFeatureControlKey("FEATURE_XMLHTTP", fileName, 1)
    End Sub

    Public Function GetBrowserEmulationMode() As UInt32
        Dim browserVersion As Integer = 7
        Using ieKey = Registry.LocalMachine.OpenSubKey("SOFTWARE\Microsoft\Internet Explorer", RegistryKeyPermissionCheck.ReadSubTree, System.Security.AccessControl.RegistryRights.QueryValues)
            Dim version = ieKey.GetValue("svcVersion")
            If version Is Nothing Then
                version = ieKey.GetValue("Version")
                If version Is Nothing Then
                    Throw New ApplicationException("Microsoft Internet Explorer is required!")
                End If
            End If
            Integer.TryParse(version.ToString().Split("."c)(0), browserVersion)
        End Using

        Dim mode As UInt32 = 11000
        ' Internet Explorer 11. Webpages containing standards-based !DOCTYPE directives are displayed in IE11 Standards mode. Default value for Internet Explorer 11.
        Select Case browserVersion
            Case 7
                mode = 7000
                ' Webpages containing standards-based !DOCTYPE directives are displayed in IE7 Standards mode. Default value for applications hosting the WebBrowser Control.
                Exit Select
            Case 8
                mode = 8000
                ' Webpages containing standards-based !DOCTYPE directives are displayed in IE8 mode. Default value for Internet Explorer 8
                Exit Select
            Case 9
                mode = 9000
                ' Internet Explorer 9. Webpages containing standards-based !DOCTYPE directives are displayed in IE9 mode. Default value for Internet Explorer 9.
                Exit Select
            Case 10
                mode = 10000
                ' Internet Explorer 10. Webpages containing standards-based !DOCTYPE directives are displayed in IE10 mode. Default value for Internet Explorer 10.
                Exit Select
            Case Else
                ' use IE11 mode by default
                Exit Select
        End Select

        Return mode
    End Function
End Class