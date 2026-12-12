add_library(hv_string examples/calls.cpp)
# Includes are repository-relative, such as "content/ds/string/impl.hpp".
target_include_directories(hv_string PUBLIC "${PROJECT_SOURCE_DIR}")
target_link_libraries(hv_string PUBLIC hv::trace hv::calls)

if(BUILD_TESTING AND NOT EMSCRIPTEN)
    add_executable(hv_string_tests tests/string_test.cpp)
    target_link_libraries(hv_string_tests PRIVATE hv_string Catch2::Catch2WithMain)
    # The snapshot test finds its file through a repository-relative source path.
    catch_discover_tests(hv_string_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
